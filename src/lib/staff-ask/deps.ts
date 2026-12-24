// src/lib/staff-ask/deps.ts
// 직원 바로 묻기(0143)의 실제 이음매 — 서비스 키 DB·NODA 찾기·모델. 읽기 실패는 던진다(라우트가 503 — 확인 못 하면 닫힘)
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { organizationBudgetStatus } from '@/lib/usage-limit';
import { filterUserInput } from '@/lib/filter';
import { prepareLikeChat } from '@/lib/capabilities/doc-search';
import { getAllowedModelIds, resolveModel } from '@/lib/model-policy';
import { complete, streamChat } from '@/lib/llm';
import { cheapestModel } from '@/lib/follow-ups';
import { buildUsageDetails, writeUsageLog } from '@/lib/assistant/persist';
import { logSystem } from '@/lib/logger';
import type { StaffAskDeps } from './service';

export const STAFF_AGENT_COLUMNS =
  'id, name, description, organization_id, department_id, tier, visibility, is_active, is_published, deleted_at, agent_type, app_definition, capabilities, model_id, system_prompt';

/** 이 기관의 지우지 않은 공식 비서(표시 순서·이름) — 직원 창 판정은 isStaffAgentChoice가 한다 */
export async function loadOrgOfficialAgents(orgId: string) {
  const { data, error } = await supabaseAdmin.from('agents').select(STAFF_AGENT_COLUMNS)
    .eq('organization_id', orgId).eq('tier', 'official').is('deleted_at', null).order('display_order', { ascending: true }).order('name', { ascending: true }).limit(500);
  if (error) throw error;
  return data ?? [];
}

export function staffAskDeps(): StaffAskDeps {
  return {
    async loadSettingsByKeyHash(hash) {
      const { data, error } = await supabaseAdmin.from('staff_ask_settings').select('organization_id, enabled, agent_ids, daily_cap').eq('key_hash', hash).maybeSingle();
      if (error) throw error;
      return data;
    },
    async loadOrg(orgId) {
      const { data, error } = await supabaseAdmin.from('organizations').select('id, name, status, logo_url, theme_color, type, allowed_ips, regulation_only, staff_ask_cap_max').eq('id', orgId).maybeSingle();
      if (error) throw error;
      return data;
    },
    async loadAgents(ids) {
      if (!ids.length) return [];
      const { data, error } = await supabaseAdmin.from('agents').select(STAFF_AGENT_COLUMNS).in('id', ids);
      if (error) throw error;
      return data ?? [];
    },
    loadOrgAgents: loadOrgOfficialAgents,
    async orgBudgetExhausted(orgId) {
      const status = await organizationBudgetStatus(orgId);
      return !!status && status.used >= status.limit;
    },
    async claim(orgId, agentId, dayStart, cap) {
      const { data, error } = await supabaseAdmin.rpc('staff_ask_claim', { p_org: orgId, p_agent: agentId, p_day_start: dayStart, p_cap: cap });
      if (error) throw error;
      const r = (data ?? {}) as { status?: string; id?: string };
      if (r.status !== 'ok' && r.status !== 'capped') throw new Error('staff_ask_claim: unexpected');
      return { status: r.status, ...(r.id ? { id: r.id } : {}) };
    },
    async passesFilter(departmentId, text) {
      const result = await filterUserInput(departmentId, text, undefined, { failClosed: true });
      return result.isValid;
    },
    prepare: (agentId, orgId, query, previousQuestion) => prepareLikeChat({ agentId, organizationId: orgId, query, ...(previousQuestion ? { previousQuestion } : {}) }),
    async resolveModel(requested, orgId) {
      return resolveModel(requested, await getAllowedModelIds(orgId)).modelId;
    },
    stream: (req) => streamChat(req),
    // 답 뒤 이어 물을 질문(2026-12-24) — 기관이 허용한 모델 중 가장 싼 것으로 작은 호출 한 번
    complete,
    async followUpModel(orgId) {
      return cheapestModel(await getAllowedModelIds(orgId));
    },
    async finishLog(id, patch) {
      const { error } = await supabaseAdmin.from('staff_ask_logs').update(patch).eq('id', id);
      if (error) await logSystem({ level: 'warning', category: 'database', message: '직원 바로 묻기 기록을 마무리하지 못했습니다', details: { code: error.code ?? 'error', result: patch.result } });
    },
    logUsage: (departmentId, agentId, usage, kind) => writeUsageLog({
      departmentId, userId: null, action: 'staff_ask', resourceType: 'agent', resourceId: agentId,
      details: buildUsageDetails(usage, { agent_id: agentId, ...(kind ? { kind } : {}) }),
    }),
    now: () => Date.now(),
  };
}
