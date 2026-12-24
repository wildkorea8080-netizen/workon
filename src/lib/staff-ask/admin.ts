// src/lib/staff-ask/admin.ts
// 직원 바로 묻기(0143) 기관 관리자 설정 — 보기·저장·링크 새로 만들기. 권한(기관 전체 관리자·대리 접근)은 라우트가 본다.
// 처음(설정 행 없음)에는 '기관 규정 안내 비서' 하나만 골라 둔다. 켜려면 링크(열쇠)가 있어야 한다. 열쇠는 한 번만 돌려주고 DB에는 SHA-256만
import { randomBytes } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { kstDay, kstDayStart } from '@/lib/kst-time';
import { pagedRows } from '@/lib/paged-select';
import {
  REGULATION_ONLY_ENABLE_REASON, REGULATION_ONLY_NO_AGENT, STAFF_ASK_DAILY_CAP, STAFF_ASK_DEFAULT_AGENT_NAME, STAFF_ASK_LOG_DAYS,
  effectiveDailyCap, isStaffAgentChoice, parseStaffSettings, pickAutoStaffAgents, type StaffRecent,
} from './spec';
import { staffKeyHash, type StaffAgent } from './service';
import { loadOrgOfficialAgents } from './deps';

export type StaffSettingsDbRow = {
  organization_id: string; enabled: boolean; enabled_at: string | null; enabled_reason: string | null;
  key_hash: string | null; agent_ids: string[]; daily_cap: number;
};

export interface StaffAdminDeps {
  loadSettings(orgId: string): Promise<StaffSettingsDbRow | null>;
  /** 이 기관의 지우지 않은 비서(판정은 isStaffAgentChoice가 한다) */
  loadOrgAgents(orgId: string): Promise<StaffAgent[]>;
  /** 오늘(한국 날) 모델을 부른 질문 수 */
  countToday(orgId: string, dayStart: string): Promise<number>;
  /** 비서마다 지금 판 규정 파일 수(읽힘·읽는 중·못 읽음) — 없는 비서는 빠져도 된다 */
  docCounts(agentIds: string[]): Promise<Map<string, StaffDocCounts>>;
  /** since 뒤 기록의 결과별 수 — 'answering'은 stuckBefore보다 앞의 것만(아직 답하는 중인 것은 빼고) */
  countResults(orgId: string, since: string, stuckBefore: string): Promise<StaffRecent>;
  /** 행 쓰기 — key_hash를 빼고 보내면 그 칸은 건드리지 않는다(설정 저장은 열쇠를 쓰지 않음 — 운영 구현은 `writeStaffSettings`) */
  upsert(row: Omit<StaffSettingsDbRow, 'key_hash'> & { key_hash?: string | null }): Promise<void>;
  now(): number;
}

/** 비서에 올린 지금 판 문서 — 읽힘(근거로 씀)·읽는 중·못 읽음(실패·읽을 수 없음·옮기기 전) */
export type StaffDocCounts = { ready: number; reading: number; failed: number };

export type StaffAdminView = {
  enabled: boolean; reason: string | null; dailyCap: number; agentIds: string[]; hasKey: boolean; todayCount: number;
  /** 하루 상한으로 고를 수 있는 가장 큰 값(0146) — 운영자가 정한 최댓값, 없으면 20,000. dailyCap은 기관이 정한 값 그대로다(실제로 세는 값은 둘 중 작은 값 — 작은 값으로 바꿔 보이면 화면이 다시 저장할 때 정한 값을 덮는다) */
  dailyCapMax: number;
  /** 처음인데 '기관 규정 안내 비서'가 없다 — 기본 비서·앱 세트에서 깔라고 안내 */
  defaultMissing: boolean;
  /** docs — 못 읽었으면 null(화면은 '확인 못 함' — 0으로 보이지 않게) */
  choices: { id: string; name: string; description: string | null; docs: StaffDocCounts | null }[];
  /** 최근 30일 결과 — 못 읽었으면 null('읽지 못함' — 0으로 보이지 않게) */
  recent: StaffRecent | null;
  /** '규정 비서 전용'(0144) — 참이면 비서는 자동(노출 중인 문서 찾기 비서 전부)·켤 때 사유 없음·링크를 만들면 켜짐 */
  regulationOnly: boolean;
};

/** 라우트가 기관 값으로 넘긴다 — 규정 비서 전용 기관은 직원 창을 단순하게(2026-12-16) */
export type StaffAdminOptions = { regulationOnly?: boolean; capMax?: number | null };

/** 답하는 중으로 남은 줄을 '끝까지 보내지 못함'으로 볼 때까지 */
const STUCK_AFTER_MS = 10 * 60 * 1000;

const kstDayStartIso = (now: number): string => kstDayStart(kstDay(now)).toISOString();

async function choicesOf(orgId: string, deps: StaffAdminDeps) {
  return (await deps.loadOrgAgents(orgId)).filter((a) => isStaffAgentChoice(a, orgId));
}

const defaultIds = (choices: StaffAgent[]) => choices.filter((a) => a.name.trim() === STAFF_ASK_DEFAULT_AGENT_NAME).slice(0, 1).map((a) => a.id);

export async function loadStaffAdmin(orgId: string, deps: StaffAdminDeps, opts: StaffAdminOptions = {}): Promise<StaffAdminView> {
  const [row, choices, todayCount] = await Promise.all([deps.loadSettings(orgId), choicesOf(orgId, deps), deps.countToday(orgId, kstDayStartIso(deps.now()))]);
  const initial = row ? null : defaultIds(choices);
  // 규정 파일을 올리기 전에 켜면 모든 질문이 '문서에서 찾지 못했습니다'로 끝난다 — 비서마다 수를 보인다(못 읽으면 null)
  const counts = choices.length ? await Promise.resolve().then(() => deps.docCounts(choices.map((a) => a.id))).catch(() => null) : new Map<string, StaffDocCounts>();
  const docsOf = (id: string): StaffDocCounts | null => {
    if (!counts) return null;
    const hit = [...counts.entries()].find(([k]) => k.toLowerCase() === id.toLowerCase());
    return hit ? hit[1] : { ready: 0, reading: 0, failed: 0 };
  };
  const now = deps.now();
  const recent = await Promise.resolve()
    .then(() => deps.countResults(orgId, new Date(now - STAFF_ASK_LOG_DAYS * 24 * 60 * 60 * 1000).toISOString(), new Date(now - STUCK_AFTER_MS).toISOString()))
    .catch(() => null);
  return {
    enabled: row?.enabled === true,
    reason: row?.enabled_reason ?? null,
    dailyCap: row?.daily_cap ?? STAFF_ASK_DAILY_CAP.default,
    dailyCapMax: effectiveDailyCap(STAFF_ASK_DAILY_CAP.max, opts.capMax),
    // 골라 둔 비서가 그 사이 고를 수 없게 됐으면(지움·끔·문서 찾기 끔) 빼고 보인다 — 화면에 체크 칸이 없어 뺄 수도 없다
    agentIds: opts.regulationOnly
      ? pickAutoStaffAgents(choices, orgId).map((a) => a.id)
      : row ? row.agent_ids.filter((id) => choices.some((a) => a.id.toLowerCase() === id.toLowerCase())) : initial!,
    hasKey: !!row?.key_hash,
    todayCount,
    defaultMissing: !opts.regulationOnly && !row && initial!.length === 0,
    choices: choices.map((a) => ({ id: a.id, name: a.name, description: a.description ?? null, docs: docsOf(a.id) })),
    recent,
    regulationOnly: opts.regulationOnly === true,
  };
}

/** restoredAgents — 비서를 하나도 고르지 않고 켜서 되돌려 넣은 비서 이름(화면이 알린다) */
export type StaffSaveResult = { ok: true; switched: 'on' | 'off' | null; enabled: boolean; restoredAgents: string[] } | { ok: false; status: number; message: string };

export async function saveStaffSettings(orgId: string, raw: Record<string, unknown>, deps: StaffAdminDeps, opts: StaffAdminOptions = {}): Promise<StaffSaveResult> {
  const [row, choices] = await Promise.all([deps.loadSettings(orgId), choicesOf(orgId, deps)]);
  if (opts.regulationOnly) {
    // 규정 비서 전용 — 비서는 자동(보낸 목록은 무시), 켤 때 사유를 적지 않았으면 정해 둔 문구로
    const auto = pickAutoStaffAgents(choices, orgId).map((a) => a.id);
    if (raw.enabled === true && auto.length === 0) return { ok: false, status: 409, message: REGULATION_ONLY_NO_AGENT };
    const typed = typeof raw.reason === 'string' ? raw.reason.trim() : '';
    raw = { ...raw, agentIds: auto, reason: raw.enabled === true && !typed ? REGULATION_ONLY_ENABLE_REASON : raw.reason };
  }
  const allowed = new Set(choices.map((a) => a.id.toLowerCase()));
  const stillChoices = (ids: string[]) => ids.filter((id) => allowed.has(id.toLowerCase()));
  const body = { ...raw };
  let restored: string[] = [];
  // 골라 두었다가 고를 수 없게 된 비서는 조용히 뗀다(그대로 두면 끄기·상한 바꾸기까지 거절된다)
  if (Array.isArray(raw.agentIds) && row) {
    const saved = new Set(row.agent_ids.map((id) => id.toLowerCase()));
    body.agentIds = (raw.agentIds as unknown[]).filter((id) => typeof id !== 'string' || allowed.has(id.toLowerCase()) || !saved.has(id.toLowerCase()));
  }
  if (raw.enabled === true && (!Array.isArray(body.agentIds) || body.agentIds.length === 0)) {
    const kept = stillChoices(row?.agent_ids ?? []);
    const fallback = kept.length ? kept : defaultIds(choices);
    if (fallback.length === 0) return { ok: false, status: 409, message: `'${STAFF_ASK_DEFAULT_AGENT_NAME}'를 먼저 '비서 관리'의 기본 비서·앱 세트에서 깔거나, 직원이 쓸 비서를 골라 주세요.` };
    body.agentIds = fallback;
    restored = fallback.map((id) => choices.find((a) => a.id.toLowerCase() === id.toLowerCase())?.name ?? '').filter(Boolean);
  }
  const parsed = parseStaffSettings(body);
  if (!parsed.ok) return { ok: false, status: 400, message: parsed.message };
  const v = parsed.value;
  // 운영자가 정한 최댓값(0146)을 넘겨 저장하지 않는다 — 요금 구간의 하루 상한
  const capMax = effectiveDailyCap(STAFF_ASK_DAILY_CAP.max, opts.capMax);
  // 이미 더 크게 정해 둔 값을 그대로 다시 보낸 것은 받는다(켜기·사유·비서만 바꾸는 저장이 막히지 않게 — 셀 때는 어차피 최댓값)
  if (v.dailyCap > capMax && v.dailyCap !== row?.daily_cap) {
    return { ok: false, status: 400, message: `하루 질문 수는 이 기관의 이용 조건에 따라 ${capMax.toLocaleString('ko-KR')}까지 정할 수 있습니다. 더 필요하면 서비스 운영자에게 문의해 주세요.` };
  }
  if (v.agentIds.some((id) => !allowed.has(id))) return { ok: false, status: 400, message: '직원 창에 둘 수 없는 비서가 들어 있습니다(기관 전체 공개·켜짐·문서 찾기가 켜진 공식 비서만).' };
  if (v.enabled && !row?.key_hash) return { ok: false, status: 409, message: '먼저 링크를 만들어 주세요.' };
  const wasEnabled = row?.enabled === true;
  await deps.upsert({
    organization_id: orgId,
    enabled: v.enabled,
    enabled_at: v.enabled ? (wasEnabled && row?.enabled_at ? row.enabled_at : new Date(deps.now()).toISOString()) : null,
    enabled_reason: v.enabled ? v.reason : null,
    agent_ids: v.agentIds,
    daily_cap: v.dailyCap,
  });
  return { ok: true, enabled: v.enabled, switched: wasEnabled === v.enabled ? null : v.enabled ? 'on' : 'off', restoredAgents: restored };
}

/** 새 열쇠 — 옛 링크는 그 순간 끊긴다. 열쇠는 돌려줄 뿐 저장하지 않는다 */
export async function issueStaffKey(orgId: string, deps: StaffAdminDeps, opts: StaffAdminOptions = {}): Promise<{ key: string; replaced: boolean; enabled: boolean }> {
  const [row, choices] = await Promise.all([deps.loadSettings(orgId), choicesOf(orgId, deps)]);
  const key = randomBytes(32).toString('base64url');
  const base: StaffSettingsDbRow = row
    ? { ...row, key_hash: staffKeyHash(key) }
    : { organization_id: orgId, enabled: false, enabled_at: null, enabled_reason: null, key_hash: staffKeyHash(key), agent_ids: defaultIds(choices), daily_cap: STAFF_ASK_DAILY_CAP.default };
  let next = base;
  if (opts.regulationOnly) {
    // 규정 비서 전용 — 링크를 만들면 바로 켠다(쓸 비서가 없으면 링크만). 이미 켜져 있으면 켠 때·사유는 그대로
    const auto = pickAutoStaffAgents(choices, orgId).map((a) => a.id);
    if (auto.length > 0) {
      const already = base.enabled && base.enabled_at && base.enabled_reason;
      next = {
        ...base, agent_ids: auto, enabled: true,
        enabled_at: already ? base.enabled_at : new Date(deps.now()).toISOString(),
        enabled_reason: already ? base.enabled_reason : REGULATION_ONLY_ENABLE_REASON,
      };
    }
  }
  await deps.upsert(next);
  return { key, replaced: !!row?.key_hash, enabled: next.enabled };
}

/** 설정 보기·저장에 넘길 기관 값 — 규정 비서 전용(0144)·하루 상한의 최댓값(0146). 못 읽으면 던진다(라우트가 503) */
export async function readStaffOrgOptions(orgId: string): Promise<{ regulationOnly: boolean; capMax: number | null }> {
  const { data, error } = await supabaseAdmin.from('organizations').select('regulation_only, staff_ask_cap_max').eq('id', orgId).maybeSingle();
  if (error) throw error;
  return { regulationOnly: data?.regulation_only === true, capMax: typeof data?.staff_ask_cap_max === 'number' ? data.staff_ask_cap_max : null };
}

/** 이 기관이 '규정 비서 전용'(0144)인가 — 라우트가 읽어 넘긴다. 못 읽으면 던진다(라우트가 503) */
export async function readRegulationOnly(orgId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from('organizations').select('regulation_only').eq('id', orgId).maybeSingle();
  if (error) throw error;
  return data?.regulation_only === true;
}

/** 설정 행 쓰기에 쓰는 Supabase 클라이언트의 꼴(시험이 바꿔 끼운다) */
type StaffSettingsClient = { from(table: 'staff_ask_settings'): any };

/**
 * 설정 행 쓰기(2026-12-16 고침). key_hash가 없는 쓰기(설정 저장)는 UPDATE로 보낸 칸만 바꾼다 —
 * 예전엔 upsert(INSERT … ON CONFLICT)라, Postgres가 기존 행과 합치기 전에 제안 행(켜짐·열쇠 없음)을
 * CHECK staff_ask_settings_enabled_pair로 거절해 링크를 만든 기관이 직원 창을 켤 수 없었다.
 * 바꾼 행이 없으면(설정 행이 아직 없음) 넣는다 — 그때는 열쇠가 없어 켜짐일 수 없다(saveStaffSettings가 409).
 */
export async function writeStaffSettings(client: StaffSettingsClient, row: Omit<StaffSettingsDbRow, 'key_hash'> & { key_hash?: string | null }, now: string): Promise<void> {
  const full = { ...row, updated_at: now };
  if (!('key_hash' in row)) {
    const { organization_id: orgId, ...patch } = full;
    const { data, error } = await client.from('staff_ask_settings').update(patch).eq('organization_id', orgId).select('organization_id');
    if (error) throw error;
    if (Array.isArray(data) && data.length > 0) return;
  }
  const { error } = await client.from('staff_ask_settings').upsert(full, { onConflict: 'organization_id' });
  if (error) throw error;
}

export function staffAdminDeps(): StaffAdminDeps {
  return {
    async loadSettings(orgId) {
      const { data, error } = await supabaseAdmin.from('staff_ask_settings')
        .select('organization_id, enabled, enabled_at, enabled_reason, key_hash, agent_ids, daily_cap').eq('organization_id', orgId).maybeSingle();
      if (error) throw error;
      return data;
    },
    loadOrgAgents: loadOrgOfficialAgents,
    async countToday(orgId, dayStart) {
      const { count, error } = await supabaseAdmin.from('staff_ask_logs').select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId).gte('created_at', dayStart).in('result', ['answering', 'answered', 'no_source']);
      if (error) throw error;
      return count ?? 0;
    },
    async countResults(orgId, since, stuckBefore) {
      const count = async (result: string, before?: string) => {
        let q = supabaseAdmin.from('staff_ask_logs').select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId).eq('result', result).gte('created_at', since);
        if (before) q = q.lt('created_at', before);
        const { count: n, error } = await q;
        if (error) throw error;
        return n ?? 0;
      };
      const [answered, noSource, unfinished, rejected, unavailable] = await Promise.all([
        count('answered'), count('no_source'), count('answering', stuckBefore), count('rejected'), count('unavailable'),
      ]);
      return { answered, noSource, unfinished, rejected, unavailable };
    },
    async docCounts(agentIds) {
      // API는 한 번에 1,000행까지만 돌려준다 — 쪽마다 끝까지 읽고, 상한에 닿았으면 모르는 것으로(덜 센 수를 내지 않음)
      const { data, error, truncated } = await pagedRows<{ agent_id: string | null; noda_status: string | null }>((a, b, c) =>
        supabaseAdmin.from('documents').select('agent_id, noda_status', c ? { count: 'exact' } : undefined)
          .in('agent_id', agentIds).is('retired_at', null).order('id').range(a, b));
      if (error) throw error;
      if (truncated) throw new Error('documents truncated');
      const out = new Map<string, StaffDocCounts>();
      for (const d of data) {
        if (!d.agent_id || d.noda_status === 'deleting' || d.noda_status === 'retired') continue;
        const c = out.get(d.agent_id) ?? { ready: 0, reading: 0, failed: 0 };
        if (d.noda_status === 'ready') c.ready += 1;
        else if (d.noda_status === 'reading') c.reading += 1;
        else c.failed += 1;
        out.set(d.agent_id, c);
      }
      return out;
    },
    upsert: (row) => writeStaffSettings(supabaseAdmin, row, new Date().toISOString()),
    now: () => Date.now(),
  };
}
