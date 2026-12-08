import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { presetsForOrganizationType } from '@/lib/agent-presets';
import { seatLimitOf } from '@/lib/user-seats';

/**
 * 기관의 비서 수 상한(2026-12-09) — `organizations.max_agents`(계약·요금제가 정함, `contract-sync.ts`가 맞춘다).
 *
 * 예전에는 슈퍼관리자 화면에 '비서(표시만)'로 보이기만 하고 어디서도 막지 않았다. 운영 한 기관이 기본 세트만으로 23개(상한 10)라
 * 무엇을 셀지 정해야 했고, **기본 비서·앱 세트는 세지 않기로** 했다(사용자 결정) — 기관이 고르지 않고 받은 것이라서.
 *
 * - 세는 것: 그 기관의 지우지 않은 **공식·부서 비서** 중 기본 세트가 아닌 것.
 *   기본 세트 = 공식 비서이고 이름이 그 기관 유형의 기본 세트(`presetsForOrganizationType`)에 있는 것(관리자가 고쳐도 기본 세트다)
 * - 세지 않는 것: 나만의 비서(직원 개인 것 — 막으면 직원마다 비서를 못 만든다)·시민 상담 비서(`public`, 기관에 하나)·지운 비서
 * - 늘리는 길 넷에서 늘리기 **전에** 본다: 공식 비서 만들기·부서 비서 만들기·나만의 비서를 부서 비서로 올리기·
 *   나만의 비서를 공식으로 승인하기(부서 비서의 승인은 이미 센 것이라 늘지 않음). 기본 세트 설치·갱신은 막지 않는다
 * - 상한이 없거나(NULL·0) 999,999 이상이면 무제한(사용자 수 상한과 같은 규칙 `seatLimitOf`)
 * - 상한·수를 못 읽으면 **늘리지 않는다**(503) — 열면 상한이 조용히 꺼진다
 * - 거의 동시에 둘을 만들면 하나 넘을 수 있다(행 잠금 없음 — 계약 관리용)
 */

export const AGENT_LIMIT_CODE = 'AGENT_LIMIT';
export const AGENT_UNKNOWN_CODE = 'AGENT_UNKNOWN';

export function agentLimitMessage(limit: number): string {
  return `기관의 비서 수 상한(${limit}개 — 기본 비서·앱 세트는 세지 않음)에 닿아 비서를 더 만들 수 없습니다. 쓰지 않는 공식·부서 비서를 지우거나, 서비스 운영자에게 계약 변경을 요청하세요.`;
}
export const AGENT_UNKNOWN_MESSAGE = '기관의 비서 수를 확인하지 못해 비서를 더하지 않았습니다. 잠시 뒤 다시 시도해 주세요.';

export type AgentSeatCheck =
  | { ok: true; used: number; limit: number | null }
  | { ok: false; status: 403 | 503; code: typeof AGENT_LIMIT_CODE | typeof AGENT_UNKNOWN_CODE; message: string; used?: number; limit?: number };

export interface AgentSeatDeps {
  /** 기관의 상한·유형. 기관이 없으면 null */
  organization(organizationId: string): Promise<{ maxAgents: unknown; type: string | null } | null>;
  /** 지우지 않은 공식·부서 비서 수 */
  sharedAgents(organizationId: string): Promise<number>;
  /** 지우지 않은 공식 비서 중 이름이 `names`에 있는 수 */
  officialNamed(organizationId: string, names: string[]): Promise<number>;
}

export function agentSeatDeps(): AgentSeatDeps {
  return {
    async organization(organizationId) {
      const { data, error } = await supabaseAdmin.from('organizations').select('max_agents, type').eq('id', organizationId).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return { maxAgents: (data as { max_agents?: unknown }).max_agents, type: ((data as { type?: string | null }).type) ?? null };
    },
    async sharedAgents(organizationId) {
      const { count, error } = await supabaseAdmin.from('agents').select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId).in('tier', ['official', 'department']).is('deleted_at', null);
      if (error) throw error;
      if (typeof count !== 'number') throw new Error('count missing');
      return count;
    },
    async officialNamed(organizationId, names) {
      if (!names.length) return 0;
      const { count, error } = await supabaseAdmin.from('agents').select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId).eq('tier', 'official').is('deleted_at', null).in('name', names);
      if (error) throw error;
      if (typeof count !== 'number') throw new Error('count missing');
      return count;
    },
  };
}

/** 기본 세트를 뺀 공식·부서 비서 수. 던진다 */
export async function countedAgents(organizationId: string, type: string | null, deps: AgentSeatDeps = agentSeatDeps()): Promise<number> {
  const names = [...new Set(presetsForOrganizationType(type).map((p) => p.name))];
  const [shared, presets] = await Promise.all([deps.sharedAgents(organizationId), deps.officialNamed(organizationId, names)]);
  return Math.max(0, shared - presets);
}

/** 이 기관에 세는 비서를 하나 더해도 되는가. 던지지 않는다 */
export async function checkAgentSeats(organizationId: string | null | undefined, deps: AgentSeatDeps = agentSeatDeps()): Promise<AgentSeatCheck> {
  // 기관을 모르면 셀 수 없다 — 열지 않는다
  if (!organizationId) return { ok: false, status: 503, code: AGENT_UNKNOWN_CODE, message: AGENT_UNKNOWN_MESSAGE };
  try {
    const org = await deps.organization(organizationId);
    if (!org) return { ok: false, status: 503, code: AGENT_UNKNOWN_CODE, message: AGENT_UNKNOWN_MESSAGE };
    const limit = seatLimitOf(org.maxAgents);
    if (limit === null) return { ok: true, used: 0, limit: null };
    const used = await countedAgents(organizationId, org.type, deps);
    if (used >= limit) return { ok: false, status: 403, code: AGENT_LIMIT_CODE, message: agentLimitMessage(limit), used, limit };
    return { ok: true, used, limit };
  } catch {
    return { ok: false, status: 503, code: AGENT_UNKNOWN_CODE, message: AGENT_UNKNOWN_MESSAGE };
  }
}

/** 화면에 보일 현황 — 상한이 없어도 센다. 못 읽으면 null */
export async function agentSeatUsage(organizationId: string, deps: AgentSeatDeps = agentSeatDeps()): Promise<{ used: number; limit: number | null } | null> {
  try {
    const org = await deps.organization(organizationId);
    if (!org) return null;
    return { used: await countedAgents(organizationId, org.type, deps), limit: seatLimitOf(org.maxAgents) };
  } catch {
    return null;
  }
}

export function agentSeatErrorBody(check: Extract<AgentSeatCheck, { ok: false }>) {
  return { ok: false as const, error: { message: check.message, code: check.code } };
}
