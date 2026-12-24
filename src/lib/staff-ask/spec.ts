// src/lib/staff-ask/spec.ts
// 직원 바로 묻기 링크(2026-12-15, 0143) — 상한·열쇠 꼴·고를 수 있는 비서·관리자 설정 검사·안내 글.
// 잎 파일(화면·라우트·엔진이 함께 쓴다, 아무것도 가져오지 않음). 설계 docs/superpowers/specs/2026-12-15-staff-ask-link-design.md

export const STAFF_ASK_QUESTION_MAX = 2000;
export const STAFF_ASK_ANSWER_MAX_TOKENS = 2400;
export const STAFF_ASK_AGENTS_MAX = 10;
export const STAFF_ASK_DAILY_CAP = { min: 1, max: 20000, default: 1000 } as const;
export const STAFF_ASK_LOG_DAYS = 30;

/**
 * 실제로 거는 하루 상한(0146) — 기관 관리자가 정한 값과 운영자가 정한 최댓값 중 작은 값.
 * 최댓값이 없거나(정하지 않음) 꼴이 틀리면 관리자가 정한 값 그대로
 */
export function effectiveDailyCap(dailyCap: number, capMax: number | null | undefined): number {
  return typeof capMax === 'number' && Number.isInteger(capMax) && capMax >= STAFF_ASK_DAILY_CAP.min ? Math.min(dailyCap, capMax) : dailyCap;
}

/** 운영자가 정하는 최댓값 읽기 — null(제한 없음) 또는 1~20,000 정수 */
/**
 * 운영자 화면의 최댓값 칸 — 적은 글을 저장할 수 있는지. 빈 칸·읽히지 않는 글은 저장하지 않는다:
 * 숫자 칸은 '-'·'e'를 치면 값이 빈 글이 되어, 예전 꼴이면 '저장'이 제한을 없앴다(없애기는 따로 둔 단추로만).
 */
export function capMaxInput(text: string, saved: number | null): { value: number | null; canSave: boolean; invalid: boolean } {
  const t = text.trim();
  if (t === '') return { value: null, canSave: false, invalid: false };
  const n = Number(t);
  if (!/^\d+$/.test(t) || !parseStaffCapMax(n).ok) return { value: null, canSave: false, invalid: true };
  return { value: n, canSave: n !== saved, invalid: false };
}

export function parseStaffCapMax(v: unknown): { ok: true; value: number | null } | { ok: false; message: string } {
  if (v === null) return { ok: true, value: null };
  if (typeof v === 'number' && Number.isInteger(v) && v >= STAFF_ASK_DAILY_CAP.min && v <= STAFF_ASK_DAILY_CAP.max) return { ok: true, value: v };
  return { ok: false, message: `하루 질문 상한의 최댓값은 ${STAFF_ASK_DAILY_CAP.min}~${STAFF_ASK_DAILY_CAP.max.toLocaleString('ko-KR')} 사이의 정수이거나 비워야 합니다.` };
}
/** 열쇠는 이 머리글로만 받는다 — 주소 경로·쿼리에 싣지 않는다(조각 `#k=`에서 화면이 읽어 보냄) */
export const STAFF_KEY_HEADER = 'x-staff-key';
export const STAFF_ASK_DEFAULT_AGENT_NAME = '기관 규정 안내 비서';
/** 화면 아래 한 줄 */
export const STAFF_ASK_DEVICE_NOTICE = '대화는 이 PC 브라우저에만 저장됩니다 — 여럿이 쓰는 PC면 다 쓴 뒤 지워 주세요.';
/** 끊긴 답 끝에 다는 안내 */
export const STAFF_ASK_CUT_NOTICE = '(답이 길어 여기서 끊겼습니다 — 궁금한 점을 나눠 다시 물어 주세요.)';

export const STAFF_ASK_MESSAGES = {
  badQuestion: `질문을 ${STAFF_ASK_QUESTION_MAX}자 이내로 적어 주세요.`,
  badKey: '링크가 맞지 않거나 바뀌었습니다. 그룹웨어 메뉴의 링크로 다시 들어와 주세요.',
  closed: '지금은 이 기관의 직원 바로 묻기를 운영하지 않습니다.',
  ipBlocked: '허용된 사무실 네트워크에서만 쓸 수 있습니다.',
  budget: '이 기관의 AI 사용 한도를 모두 써서 지금은 답할 수 없습니다. 기관 관리자에게 문의해 주세요.',
  capped: '오늘 질문할 수 있는 횟수가 모두 찼습니다. 내일 다시 이용해 주세요.',
  rejected: '주민등록번호 같은 개인정보나 쓸 수 없는 말이 들어 있어 답하지 않았습니다. 빼고 다시 물어 주세요.',
  unavailable: '지금 답하지 못했습니다. 잠시 뒤 다시 물어 주세요.',
  noAgent: '쓸 수 있는 비서가 없습니다. 기관 관리자에게 문의해 주세요.',
  agentNotFound: '고른 비서를 지금 쓸 수 없습니다. 화면을 새로 고쳐 주세요.',
  docNotFound: '문서를 찾을 수 없습니다.',
  /** 비서에 읽힌 규정 파일이 없을 때(2026-12-19) — 모델을 부르지 않고 이 글로 답한다 */
  noDocuments: '이 비서에는 아직 읽힌 규정 파일이 없어 답하지 않았습니다. 기관 관리자에게 규정 파일 등록을 요청해 주세요.',
} as const;

/** 열쇠 꼴 — 32바이트 base64url(43자) */
export function isStaffKey(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
}

/** 직원 창 비서에게 붙이는 지시 — 비서 지시문 뒤에 붙는다 */
/**
 * 고른 비서에 읽힌 규정 파일이 없을 때 관리자 화면 안내(2026-12-15) — 읽는 중·못 읽음·없음을 가른다(올린 뒤 읽는 중인데 '올려 주세요'라고 하지 않게).
 * 읽힌 파일이 있거나 수를 모르면 null
 */
/** 최근 STAFF_ASK_LOG_DAYS(30)일 직원 질문 결과(관리자 화면) — 질문 글 없이 수만. unfinished = 답을 끝까지 보내지 못함(창을 닫음 등) */
export type StaffRecent = { answered: number; noSource: number; unfinished: number; rejected: number; unavailable: number };

/** 근거 문서를 못 찾은 질문이 많으면(5번 이상 중 20% 이상) 규정 파일이 모자랄 수 있다고 알린다 */
export function staffRecentNote(r: StaffRecent): string | null {
  const asked = r.answered + r.noSource;
  if (asked < 5 || r.noSource / asked < 0.2) return null;
  return `근거 문서를 찾지 못한 질문이 ${Math.round((r.noSource / asked) * 100)}%입니다 — 직원이 묻는 규정이 아직 올라오지 않았을 수 있습니다. 자주 찾는 규정·지침이 모두 올라왔는지 확인해 주세요.`;
}

export function staffAskDocsWarning(docs: { ready: number; reading: number; failed: number } | null): string | null {
  if (!docs || docs.ready > 0) return null;
  if (docs.reading > 0) return `규정 파일 ${docs.reading}개를 읽는 중입니다 — 다 읽어야 답에 씁니다(보통 몇 분). 그 전에는 '문서에서 찾지 못했습니다'로 답합니다.`;
  if (docs.failed > 0) return `읽지 못한 규정 파일만 있습니다 — '문서 관리'에서 까닭을 보고 다시 시도하거나 다른 형식으로 올려 주세요.`;
  return `아직 규정 파일이 없어 직원 질문에 '문서에서 찾지 못했습니다'로만 답합니다 — '문서 관리'에서 이 비서를 골라 규정 파일을 올려 주세요.`;
}

export function staffAskGuide(orgName: string): string {
  return [
    `[직원 바로 묻기] 지금은 ${orgName} 직원이 업무 중에 묻는 질문에 답합니다.`,
    '- 참고 자료(이 기관 문서)에 있는 내용만 답하세요. 자료에 없으면 지어내지 말고 "문서에서 찾지 못했습니다"라고 답하세요',
    '- 근거로 쓴 문장 끝에 참고 자료의 번호를 [1]처럼 붙이고, 규정 이름과 조문·쪽을 함께 밝히세요',
    '- 결론(가능·불가·절차)을 먼저 쓰고, 해석이 갈리면 담당 부서에 확인하라고 안내하세요',
  ].join('\n');
}

export type StaffAgentRow = {
  id: string;
  organization_id: string | null;
  tier: string | null;
  visibility: string | null;
  is_active: boolean | null;
  is_published: boolean | null;
  deleted_at: string | null;
  agent_type: string | null;
  app_definition: unknown;
  capabilities: unknown;
};

/** 직원 창에 고를 수 있는 비서 — 이 기관의 공식·기관 전체 공개·켜짐·노출·대화형·문서 찾기 켜짐 */
export function isStaffAgentChoice(a: StaffAgentRow | null, orgId: string): a is StaffAgentRow {
  if (!a || a.organization_id !== orgId) return false;
  if (a.tier !== 'official' || a.visibility !== 'organization') return false;
  if (a.is_active !== true || a.is_published !== true || a.deleted_at) return false;
  if ((a.agent_type ?? 'chat') !== 'chat' || (a.app_definition !== null && a.app_definition !== undefined)) return false;
  const caps = a.capabilities;
  return !!caps && typeof caps === 'object' && !Array.isArray(caps) && 'doc_search' in caps;
}

/**
 * '규정 비서 전용' 기관(0144)의 직원 창 비서(2026-12-16) — 따로 고르지 않고 비서 관리에서 '노출 중'인 문서 찾기 비서 전부.
 * 받은 순서(표시 순서·이름)대로 STAFF_ASK_AGENTS_MAX개까지
 */
export function pickAutoStaffAgents<T extends StaffAgentRow>(rows: T[], orgId: string): T[] {
  return rows.filter((a) => isStaffAgentChoice(a, orgId)).slice(0, STAFF_ASK_AGENTS_MAX);
}

/** '규정 비서 전용' 기관은 켤 때 사유를 묻지 않는다 — 보안 기록에 이 문구로 남긴다(DB CHECK가 사유를 요구) */
export const REGULATION_ONLY_ENABLE_REASON = '규정 비서 전용 기관 — 관리자가 켬';

/** '규정 비서 전용' 기관에서 쓸 비서가 없을 때 */
export const REGULATION_ONLY_NO_AGENT = "직원 창에 나올 비서가 없습니다 — '비서 관리'에서 '참고 문서 찾기'를 켠 비서를 '노출 중'으로 두세요.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StaffSettingsInput = { enabled: boolean; reason: string | null; agentIds: string[]; dailyCap: number };

/** 관리자 설정 검사 — 다듬은 값 또는 까닭 글 */
export function parseStaffSettings(raw: Record<string, unknown>): { ok: true; value: StaffSettingsInput } | { ok: false; message: string } {
  if (typeof raw.enabled !== 'boolean') return { ok: false, message: '켜기 여부를 확인해 주세요.' };
  let reason: string | null = null;
  if (raw.reason !== undefined && raw.reason !== null && raw.reason !== '') {
    if (typeof raw.reason !== 'string') return { ok: false, message: '사유를 글로 적어 주세요.' };
    const s = raw.reason.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length > 300) return { ok: false, message: '사유는 300자 이내로 적어 주세요.' };
    reason = s || null;
  }
  if (raw.enabled && !reason) return { ok: false, message: '켜는 사유를 300자 이내로 적어 주세요.' };
  const list = raw.agentIds ?? [];
  if (!Array.isArray(list)) return { ok: false, message: '비서를 목록으로 보내 주세요.' };
  const agentIds: string[] = [];
  for (const id of list as unknown[]) {
    if (typeof id !== 'string' || !UUID.test(id)) return { ok: false, message: '비서 선택이 올바르지 않습니다.' };
    const v = id.toLowerCase();
    if (!agentIds.includes(v)) agentIds.push(v);
  }
  if (agentIds.length > STAFF_ASK_AGENTS_MAX) return { ok: false, message: `비서는 ${STAFF_ASK_AGENTS_MAX}개까지 고를 수 있습니다.` };
  if (raw.enabled && agentIds.length === 0) return { ok: false, message: '직원이 쓸 비서를 하나 이상 골라 주세요.' };
  const cap = raw.dailyCap ?? STAFF_ASK_DAILY_CAP.default;
  if (typeof cap !== 'number' || !Number.isInteger(cap) || cap < STAFF_ASK_DAILY_CAP.min || cap > STAFF_ASK_DAILY_CAP.max) {
    return { ok: false, message: `하루 질문 수는 ${STAFF_ASK_DAILY_CAP.min}~${STAFF_ASK_DAILY_CAP.max.toLocaleString('ko-KR')} 사이로 정해 주세요.` };
  }
  return { ok: true, value: { enabled: raw.enabled, reason, agentIds, dailyCap: cap } };
}
