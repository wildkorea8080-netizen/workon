// src/lib/staff-ask/handoff.ts
// 직원 바로 묻기 — 근거를 못 찾은 질문을 담당자에게 남기기(2026-12-24, 0145).
// 남기기는 DB 함수 한 번(기관 잠금 뒤 실제 답의 기록인지·이미 남겼는지·하루/전체 상한을 함께 본다). 자격(열쇠·IP)과 관리자 권한은 라우트가 본다.
// 읽기·쓰기 실패는 던진다(라우트가 503) — '없음'으로 답하지 않는다.
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { kstDay, kstDayStart } from '@/lib/kst-time';
import {
  HANDOFF_DAILY_CAP, HANDOFF_LIST_MAX, HANDOFF_MESSAGES, HANDOFF_TOTAL_CAP, HANDOFF_WINDOW_HOURS, parseHandoffInput, type HandoffItem,
} from './handoff-spec';

export type HandoffAddStatus = 'ok' | 'not_eligible' | 'duplicate' | 'capped' | 'full';
export type HandoffAddArgs = {
  orgId: string; logId: string; question: string; name: string | null; contact: string | null;
  since: string; dayStart: string; dailyCap: number; totalCap: number;
};
export interface HandoffDeps {
  add(args: HandoffAddArgs): Promise<HandoffAddStatus>;
  now(): number;
}

const STATUSES: readonly HandoffAddStatus[] = ['ok', 'not_eligible', 'duplicate', 'capped', 'full'];

export function handoffDeps(): HandoffDeps {
  return {
    async add(a) {
      const { data, error } = await supabaseAdmin.rpc('staff_ask_handoff_add', {
        p_org: a.orgId, p_log: a.logId, p_question: a.question, p_name: a.name, p_contact: a.contact,
        p_since: a.since, p_day_start: a.dayStart, p_daily_cap: a.dailyCap, p_total_cap: a.totalCap,
      });
      if (error) throw error;
      if (!STATUSES.includes(data as HandoffAddStatus)) throw new Error('staff_ask_handoff_add: unexpected');
      return data as HandoffAddStatus;
    },
    now: () => Date.now(),
  };
}

const REJECTIONS: Record<Exclude<HandoffAddStatus, 'ok'>, { status: number; message: string }> = {
  not_eligible: { status: 400, message: HANDOFF_MESSAGES.notEligible },
  duplicate: { status: 409, message: HANDOFF_MESSAGES.duplicate },
  capped: { status: 429, message: HANDOFF_MESSAGES.capped },
  full: { status: 429, message: HANDOFF_MESSAGES.capped },
};

/** 질문 남기기 — 입력이 틀리면 DB를 부르지 않는다. DB가 실패하면 던진다 */
export async function submitHandoff(orgId: string, body: Record<string, unknown>, deps: HandoffDeps): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const parsed = parseHandoffInput(body);
  if (!parsed.ok) return { ok: false, status: 400, message: parsed.message };
  const now = deps.now();
  const status = await deps.add({
    orgId, ...parsed.value,
    since: new Date(now - HANDOFF_WINDOW_HOURS * 3600_000).toISOString(),
    dayStart: kstDayStart(kstDay(now)).toISOString(),
    dailyCap: HANDOFF_DAILY_CAP, totalCap: HANDOFF_TOTAL_CAP,
  });
  return status === 'ok' ? { ok: true } : { ok: false, ...REJECTIONS[status] };
}

type Row = { id: string; question: string; asker_name: string | null; asker_contact: string | null; agent_id: string | null; handled_at: string | null; created_at: string };

/** 관리자 목록 — 이 기관이 받은 질문, 최근 것부터 200건. 비서 이름을 못 읽어도 던진다 */
export async function listHandoffs(orgId: string): Promise<HandoffItem[]> {
  const { data, error } = await supabaseAdmin
    .from('staff_ask_handoffs')
    .select('id, question, asker_name, asker_contact, agent_id, handled_at, created_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(HANDOFF_LIST_MAX);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const agentIds = Array.from(new Set(rows.map((r) => r.agent_id).filter((id): id is string => !!id)));
  const names = new Map<string, string>();
  if (agentIds.length) {
    const agents = await supabaseAdmin.from('agents').select('id, name').in('id', agentIds);
    if (agents.error) throw agents.error;
    for (const a of (agents.data ?? []) as { id: string; name: string }[]) names.set(a.id, a.name);
  }
  return rows.map((r) => ({
    id: r.id, question: r.question, name: r.asker_name, contact: r.asker_contact,
    agentName: r.agent_id ? names.get(r.agent_id) ?? null : null, handled: r.handled_at !== null, createdAt: r.created_at,
  }));
}

/** 처리함 표시·풀기 — 이 기관의 것만. 바뀐 줄이 없으면(없는 id·다른 기관) false */
export async function setHandoffHandled(orgId: string, id: string, handled: boolean, now: number = Date.now()): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('staff_ask_handoffs')
    .update({ handled_at: handled ? new Date(now).toISOString() : null })
    .eq('id', id)
    .eq('organization_id', orgId)
    .select('id');
  if (error) throw error;
  return (data ?? []).length > 0;
}

/** 지우기 — 이 기관의 것만. 지운 줄이 없으면 false */
export async function deleteHandoff(orgId: string, id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from('staff_ask_handoffs').delete().eq('id', id).eq('organization_id', orgId).select('id');
  if (error) throw error;
  return (data ?? []).length > 0;
}
