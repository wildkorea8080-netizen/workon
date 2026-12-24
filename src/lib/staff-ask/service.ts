// src/lib/staff-ask/service.ts
// 직원 바로 묻기 링크(2026-12-15, 0143) — 로그인 없는 직원 질문 한 번.
// 열쇠(SHA-256)로 기관 설정을 찾고 → 켜짐·기관 상태·접속 허용 IP → 고른 비서(질문마다 다시 확인) → 기관 예산 → 하루 상한 → 개인정보·금지어
// → 문서 찾기(prepareLikeChat) → 모델 한 번(answer-stream) → 숫자 확인·요일 맞대기 → 사용 기록(staff_ask)·기록 마무리(글 없음).
// **확인 못 하면 닫힘** — 읽기 실패는 던진다(라우트가 503). 시민 상담 창(public-ask)과 같은 결.
import { createHash } from 'crypto';
import type { LlmCompletion, LlmRequest, LlmStreamEvent, LlmUsage } from '@/lib/llm/types';
import { suggestFollowUps } from '@/lib/follow-ups';
import type { RetrievedChunk } from '@/lib/db';
import { buildSystemPrompt } from '@/lib/assistant/prompt';
import { todayAddendum } from '@/lib/today-prompt';
import { findWeekdayMismatches, weekdayCheckNote } from '@/lib/weekday-check';
import { checkNumbers, numbersIn } from '@/lib/assistant/number-check';
import { isIpAllowed } from '@/lib/ip-access';
import { kstDay, kstDayStart } from '@/lib/kst-time';
import { isStoppedOrgStatus } from '@/lib/org-status';
import { streamGroundedAnswer } from '@/lib/answer-stream';
import {
  STAFF_ASK_ANSWER_MAX_TOKENS, STAFF_ASK_CUT_NOTICE, STAFF_ASK_MESSAGES, STAFF_ASK_QUESTION_MAX,
  effectiveDailyCap, isStaffAgentChoice, isStaffKey, pickAutoStaffAgents, staffAskGuide, type StaffAgentRow,
} from './spec';

export type StaffOrg = { id: string; name: string; status: string | null; logo_url: string | null; theme_color: string | null; type: string | null; allowed_ips: string[] | null;
  /** '규정 비서 전용'(0144) — 참이면 직원 창 비서는 노출 중인 문서 찾기 비서 전부 */
  regulation_only?: boolean | null;
  /** 하루 질문 상한의 최댓값(0146) — 운영자가 요금 구간에 맞춰 정한다. 없으면 제한 없음 */
  staff_ask_cap_max?: number | null };
export type StaffSettingsRow = { organization_id: string; enabled: boolean; agent_ids: string[]; daily_cap: number };
export type StaffAgent = StaffAgentRow & { name: string; description: string | null; department_id: string; model_id: string | null; system_prompt: string | null };
export type StaffLogPatch = { result: 'answered' | 'no_source' | 'rejected' | 'unavailable'; input_tokens?: number; output_tokens?: number };

/** 바깥(DB·NODA·모델)과의 이음매 — 읽기 실패는 던진다 */
export interface StaffAskDeps {
  loadSettingsByKeyHash(hash: string): Promise<StaffSettingsRow | null>;
  loadOrg(orgId: string): Promise<StaffOrg | null>;
  /** 고른 id의 비서 행(없는 것은 빠짐) */
  loadAgents(ids: string[]): Promise<StaffAgent[]>;
  /** 이 기관의 지우지 않은 공식 비서(표시 순서·이름) — '규정 비서 전용' 기관만 부른다 */
  loadOrgAgents?(orgId: string): Promise<StaffAgent[]>;
  orgBudgetExhausted(orgId: string): Promise<boolean>;
  claim(orgId: string, agentId: string, dayStart: string, cap: number): Promise<{ status: 'ok' | 'capped'; id?: string }>;
  passesFilter(departmentId: string, text: string): Promise<boolean>;
  /** `searched: false` = 찾을 문서가 없었다(읽힌 비서 문서도 공통 문서도 없음) */
  prepare(agentId: string, orgId: string, query: string, previousQuestion?: string): Promise<{ chunks: RetrievedChunk[]; systemAddendum?: string; searched?: boolean } | null>;
  resolveModel(requested: string | null, orgId: string): Promise<string>;
  stream(req: LlmRequest): AsyncGenerator<LlmStreamEvent>;
  finishLog(id: string, patch: StaffLogPatch): Promise<void>;
  /** kind — 답이 아닌 호출의 표시('follow_up'). 답은 비운다(도입 현황이 표시 없는 기록을 답변 수로 센다) */
  logUsage(departmentId: string, agentId: string, usage: LlmUsage, kind?: 'follow_up'): Promise<void>;
  now(): number;
  /** (2026-12-24) 답 뒤 이어 물을 질문 — 둘 다 있을 때만 만든다. 모델은 기관이 허용한 것 중 가장 싼 것 */
  complete?(req: LlmRequest): Promise<LlmCompletion>;
  followUpModel?(orgId: string): Promise<string>;
}

export type StaffRejection = { ok: false; status: number; code: string; message: string };
export type StaffAccess = { ok: true; org: StaffOrg; settings: StaffSettingsRow; agents: StaffAgent[] };

/** 화면으로 가는 근거 조각 — 유사도는 내보내지 않는다(0) */
export type StaffChunk = Pick<RetrievedChunk, 'documentId' | 'documentTitle' | 'chunkIndex' | 'n' | 'text' | 'page' | 'cellRange' | 'section' | 'scope' | 'editionYear' | 'effectiveFrom'> & { similarity: 0 };

export type StaffAskEvent =
  | { type: 'delta'; text: string }
  /** `handoffId`(2026-12-24, 0145) — 이 답의 기록 번호. 답이 문서를 인용하지 못했을 때 화면이 '담당자에게 질문 남기기'에 싣는다 */
  | { type: 'done'; found: boolean; chunks: StaffChunk[]; unverified: string[]; weekdayNote: string | null; handoffId?: string }
  /** 답 뒤 이어 물을 질문(2026-12-24) — `done` 뒤에 따로 온다(근거 칩이 이것을 기다리지 않게). 없으면 오지 않는다 */
  | { type: 'followups'; questions: string[] }
  | { type: 'error'; message: string };

export type StaffConfig = { orgName: string; logoUrl: string | null; themeColor: string | null; agents: { id: string; name: string; description: string | null }[] };

export const staffKeyHash = (key: string): string => createHash('sha256').update(key).digest('hex');

const reject = (status: number, code: string, message: string): StaffRejection => ({ ok: false, status, code, message });

/** 열쇠·켜짐·기관 상태·접속 허용 IP·고른 비서 — 질문·설정·원본 요청이 모두 이것으로 시작한다 */
export async function resolveStaffAccess(key: unknown, ip: string | null, deps: Pick<StaffAskDeps, 'loadSettingsByKeyHash' | 'loadOrg' | 'loadAgents' | 'loadOrgAgents'>): Promise<StaffAccess | StaffRejection> {
  if (!isStaffKey(key)) return reject(401, 'bad_key', STAFF_ASK_MESSAGES.badKey);
  const settings = await deps.loadSettingsByKeyHash(staffKeyHash(key));
  if (!settings) return reject(401, 'bad_key', STAFF_ASK_MESSAGES.badKey);
  const org = await deps.loadOrg(settings.organization_id);
  if (!org || !settings.enabled || isStoppedOrgStatus(org.status)) return reject(403, 'closed', STAFF_ASK_MESSAGES.closed);
  // 허용 목록이 있으면 주소를 모를 때도 닫는다 — 로그인 없는 창이라 열쇠 다음 칸이 이것뿐이다(isIpAllowed는 모르면 연다)
  const allowed = org.allowed_ips ?? [];
  if (allowed.length > 0 && (!ip || !isIpAllowed(ip, allowed))) return reject(403, 'ip_blocked', STAFF_ASK_MESSAGES.ipBlocked);
  let agents: StaffAgent[];
  if (org.regulation_only === true) {
    // 규정 비서 전용 — 따로 고른 목록이 아니라 지금 노출 중인 문서 찾기 비서 전부(비서 관리에서 노출을 끄면 바로 빠짐)
    if (!deps.loadOrgAgents) throw new Error('staff-ask: loadOrgAgents missing');
    agents = pickAutoStaffAgents(await deps.loadOrgAgents(org.id), org.id);
  } else {
    const rows = settings.agent_ids.length ? await deps.loadAgents(settings.agent_ids) : [];
    const byId = new Map(rows.map((a) => [a.id.toLowerCase(), a]));
    agents = settings.agent_ids
      .map((id) => byId.get(id.toLowerCase()) ?? null)
      .filter((a): a is StaffAgent => !!a && isStaffAgentChoice(a, org.id));
  }
  if (agents.length === 0) return reject(503, 'no_agent', STAFF_ASK_MESSAGES.noAgent);
  return { ok: true, org, settings, agents };
}

/** 화면 설정(GET) — 비서 이름·설명만 */
export function loadStaffConfig(access: StaffAccess): StaffConfig {
  return {
    orgName: access.org.name,
    logoUrl: access.org.logo_url ? `/api/branding/logo?org=${access.org.id}` : null,
    themeColor: access.org.theme_color,
    agents: access.agents.map((a) => ({ id: a.id, name: a.name, description: a.description ?? null })),
  };
}

/** 화면으로 보낼 근거 조각 — 유사도 등 내부 값은 빼고 근거 창이 쓰는 칸만 */
export function toStaffChunk(c: RetrievedChunk): StaffChunk {
  return {
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    chunkIndex: c.chunkIndex,
    ...(typeof c.n === 'number' ? { n: c.n } : {}),
    text: c.text ?? '',
    similarity: 0,
    page: c.page ?? null,
    cellRange: c.cellRange ?? null,
    section: c.section ?? null,
    ...(c.scope === 'common' ? { scope: 'common' as const } : {}),
    ...(typeof c.editionYear === 'number' ? { editionYear: c.editionYear } : {}),
    ...(typeof c.effectiveFrom === 'string' ? { effectiveFrom: c.effectiveFrom } : {}),
  };
}

/** 질문 하나 — 거절이면 상태 코드와 안내, 아니면 흘려 보낼 이벤트 열 */
export async function askStaff(
  input: { key: unknown; ip: string | null; agentId: unknown; question: unknown; previousQuestion?: unknown },
  deps: StaffAskDeps,
): Promise<StaffRejection | { ok: true; events: AsyncGenerator<StaffAskEvent> }> {
  const question = typeof input.question === 'string' ? input.question.normalize('NFC').trim() : '';
  if (!question || question.length > STAFF_ASK_QUESTION_MAX) return reject(400, 'bad_question', STAFF_ASK_MESSAGES.badQuestion);
  const previous = typeof input.previousQuestion === 'string' ? input.previousQuestion.normalize('NFC').trim().slice(0, STAFF_ASK_QUESTION_MAX) : '';

  const access = await resolveStaffAccess(input.key, input.ip, deps);
  if (!access.ok) return access;
  const agentId = typeof input.agentId === 'string' ? input.agentId.toLowerCase() : '';
  const agent = access.agents.find((a) => a.id.toLowerCase() === agentId);
  if (!agent) return reject(404, 'agent_not_found', STAFF_ASK_MESSAGES.agentNotFound);
  const { org, settings } = access;
  if (await deps.orgBudgetExhausted(org.id)) return reject(429, 'budget', STAFF_ASK_MESSAGES.budget);

  const claim = await deps.claim(org.id, agent.id, kstDayStart(kstDay(deps.now())).toISOString(), effectiveDailyCap(settings.daily_cap, org.staff_ask_cap_max));
  if (claim.status !== 'ok' || !claim.id) return reject(429, 'capped', STAFF_ASK_MESSAGES.capped);
  const logId = claim.id;
  const finish = (patch: StaffLogPatch) => deps.finishLog(logId, patch);

  try {
    if (!(await deps.passesFilter(agent.department_id, question))) {
      await finish({ result: 'rejected' });
      return reject(400, 'rejected', STAFF_ASK_MESSAGES.rejected);
    }
    const prepared = await deps.prepare(agent.id, org.id, question, previous || undefined);
    if (!prepared) {
      await finish({ result: 'unavailable' });
      return reject(503, 'unavailable', STAFF_ASK_MESSAGES.unavailable);
    }
    // 읽힌 규정 파일이 없으면 모델을 부르지 않는다(2026-12-19) — 참고 자료 없이 부르면 일반 지식으로 쓴 답이 규정 답처럼 보일 수 있다
    if (prepared.searched === false) {
      await finish({ result: 'no_source' });
      return { ok: true, events: noDocumentsAnswer(logId) };
    }
    const model = await deps.resolveModel(agent.model_id, org.id);
    return { ok: true, events: answer({ org, agent, question, prepared, model, finish, logId }, deps) };
  } catch (err) {
    await finish({ result: 'unavailable' }).catch(() => {});
    throw err;
  }
}

async function* noDocumentsAnswer(logId: string): AsyncGenerator<StaffAskEvent> {
  yield { type: 'delta', text: STAFF_ASK_MESSAGES.noDocuments };
  yield { type: 'done', found: false, chunks: [], unverified: [], weekdayNote: null, handoffId: logId };
}

async function* answer(
  run: { org: StaffOrg; agent: StaffAgent; question: string; prepared: { chunks: RetrievedChunk[]; systemAddendum?: string }; model: string; finish: (patch: StaffLogPatch) => Promise<void>; logId: string },
  deps: StaffAskDeps,
): AsyncGenerator<StaffAskEvent> {
  const { org, agent, question, prepared, model, finish, logId } = run;
  const system = buildSystemPrompt(agent.system_prompt, [prepared.systemAddendum, staffAskGuide(org.name), todayAddendum()]);
  let text = '';
  let usage: LlmUsage | null = null;
  for await (const ev of streamGroundedAnswer({ system, question, model, maxTokens: STAFF_ASK_ANSWER_MAX_TOKENS, cutNotice: STAFF_ASK_CUT_NOTICE, stream: deps.stream })) {
    if (ev.type === 'delta') yield ev;
    else if (ev.type === 'end') { text = ev.text; usage = ev.usage; }
    else {
      await finish({ result: 'unavailable' }).catch(() => {});
      yield { type: 'error', message: STAFF_ASK_MESSAGES.unavailable };
      return;
    }
  }
  const found = prepared.chunks.length > 0;
  const unverified = found ? checkNumbers(text, [...numbersIn(system), ...numbersIn(question)]) : [];
  const wrongDays = findWeekdayMismatches(text, deps.now());
  const weekdayNote = wrongDays.length ? weekdayCheckNote(wrongDays, '직접 확인하세요') : null;
  if (usage) await deps.logUsage(agent.department_id, agent.id, usage);
  await finish({ result: found ? 'answered' : 'no_source', input_tokens: usage?.input_tokens ?? 0, output_tokens: usage?.output_tokens ?? 0 });
  yield { type: 'done', found, chunks: prepared.chunks.map(toStaffChunk), unverified, weekdayNote, handoffId: logId };

  // 답 뒤 이어 물을 질문(2026-12-24) — 답은 이미 끝났다. 근거로 답했을 때만 작은 호출 한 번, 실패는 삼킨다(답의 실패로 보이지 않게)
  if (!found || !deps.complete || !deps.followUpModel) return;
  try {
    const followModel = await deps.followUpModel(org.id);
    const follow = await suggestFollowUps({ question, answer: text, model: followModel }, deps.complete);
    // 읽을 질문이 없어도 쓴 토큰은 기록한다(기관 예산·월 토큰)
    if (follow.usage) await deps.logUsage(agent.department_id, agent.id, follow.usage, 'follow_up');
    if (follow.questions.length > 0) yield { type: 'followups', questions: follow.questions };
  } catch {
    // 제안은 덤이다 — 못 만들면 내지 않는다
  }
}
