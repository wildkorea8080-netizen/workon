// '규정 비서 전용' 기관의 직원 바로 묻기를 단순하게(2026-12-16, 사용자 결정)
// ① 직원 창 비서 = 비서 관리에서 '노출 중'인 문서 찾기 비서 전부(따로 체크하지 않음, 10개까지, 표시 순서대로)
// ② 링크를 만들면 바로 켜진다 ③ 켤 때 사유를 적지 않아도 된다(정해 둔 문구로 남김)
// 규정 비서 전용이 아닌 기관은 예전 그대로(고른 비서·사유 필수).
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { issueStaffKey, loadStaffAdmin, saveStaffSettings, type StaffAdminDeps, type StaffSettingsDbRow } from '@/lib/staff-ask/admin';
import { resolveStaffAccess, type StaffAgent, type StaffAskDeps, type StaffOrg } from '@/lib/staff-ask/service';
import { REGULATION_ONLY_ENABLE_REASON, STAFF_ASK_AGENTS_MAX, pickAutoStaffAgents } from '@/lib/staff-ask/spec';

const ORG = '11111111-1111-4111-8111-111111111111';
const RULE = '22222222-2222-4222-8222-222222222222';
const DUTY = '33333333-3333-4333-8333-333333333333';
const DRAFT = '44444444-4444-4444-8444-444444444444';
const HIDDEN = '55555555-5555-4555-8555-555555555555';
const KEY = 'k'.repeat(43);

const agent = (id: string, name: string, over: Partial<StaffAgent> = {}): StaffAgent => ({
  id, name, description: null, department_id: 'd', model_id: null, system_prompt: null, organization_id: ORG, tier: 'official', visibility: 'organization',
  is_active: true, is_published: true, deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} }, ...over,
});
const AGENTS = [
  agent(RULE, '기관 규정 안내 비서'),
  agent(DUTY, '업무 분장 안내 비서'),
  agent(DRAFT, '공문 초안 작성 비서', { capabilities: { document: {} } }), // 문서 찾기 없음 — 빠짐
  agent(HIDDEN, '인사 규정 비서', { is_published: false }), // 노출 대기중 — 빠짐
];

describe('pickAutoStaffAgents', () => {
  it('노출 중인 문서 찾기 비서만, 받은 순서대로, 10개까지', () => {
    expect(pickAutoStaffAgents(AGENTS, ORG).map((a) => a.id)).toEqual([RULE, DUTY]);
    const many = Array.from({ length: 13 }, (_, i) => agent(`66666666-6666-4666-8666-${String(i).padStart(12, '0')}`, `비서 ${i}`));
    expect(pickAutoStaffAgents(many, ORG)).toHaveLength(STAFF_ASK_AGENTS_MAX);
    expect(pickAutoStaffAgents(many, ORG)[0].name).toBe('비서 0');
  });
});

function adminDeps(row: StaffSettingsDbRow | null) {
  const saved: Record<string, unknown>[] = [];
  const d: StaffAdminDeps = {
    loadSettings: async () => row,
    loadOrgAgents: async () => AGENTS,
    countToday: async () => 0,
    countResults: async () => ({ answered: 0, noSource: 0, unfinished: 0, rejected: 0, unavailable: 0 }),
    docCounts: async () => new Map(),
    upsert: async (r) => { saved.push({ ...r }); },
    now: () => Date.parse('2026-12-16T09:00:00Z'),
  };
  return { d, saved };
}
const linked: StaffSettingsDbRow = { organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [RULE], daily_cap: 1000 };

describe('관리자 — 규정 비서 전용 기관', () => {
  it('보기: 고른 비서 = 노출 중인 문서 찾기 비서 전부, regulationOnly 표시', async () => {
    const { d } = adminDeps(linked);
    const v = await loadStaffAdmin(ORG, d, { regulationOnly: true });
    expect(v.regulationOnly).toBe(true);
    expect(v.agentIds).toEqual([RULE, DUTY]);
  });
  it('저장: 사유 없이 켜진다 — 정해 둔 문구로 남기고, 보낸 비서 목록은 무시하고 자동 목록으로', async () => {
    const { d, saved } = adminDeps(linked);
    expect(await saveStaffSettings(ORG, { enabled: true, agentIds: [RULE], dailyCap: 1000 }, d, { regulationOnly: true })).toMatchObject({ ok: true, switched: 'on' });
    expect(saved[0]).toMatchObject({ enabled: true, enabled_reason: REGULATION_ONLY_ENABLE_REASON, agent_ids: [RULE, DUTY] });
    expect(saved[0]).not.toHaveProperty('key_hash');
  });
  it('저장: 적은 사유가 있으면 그것을 남긴다', async () => {
    const { d, saved } = adminDeps(linked);
    await saveStaffSettings(ORG, { enabled: true, reason: '규정 안내 시작', dailyCap: 1000 }, d, { regulationOnly: true });
    expect(saved[0]).toMatchObject({ enabled_reason: '규정 안내 시작' });
  });
  it('저장: 쓸 비서가 하나도 없으면 켜지 않고 비서 관리로 안내(409)', async () => {
    const { d } = adminDeps(linked);
    d.loadOrgAgents = async () => [agent(HIDDEN, '인사 규정 비서', { is_published: false })];
    const r = await saveStaffSettings(ORG, { enabled: true, dailyCap: 1000 }, d, { regulationOnly: true });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok ? '' : r.message).toContain('노출 중');
  });
  it('링크 만들기: 바로 켜진다(사유는 정해 둔 문구), 이미 켜져 있으면 켠 때·사유를 그대로', async () => {
    const first = adminDeps(null);
    const r = await issueStaffKey(ORG, first.d, { regulationOnly: true });
    expect(r.enabled).toBe(true);
    expect(first.saved[0]).toMatchObject({ enabled: true, enabled_reason: REGULATION_ONLY_ENABLE_REASON, agent_ids: [RULE, DUTY] });
    expect(first.saved[0].enabled_at).toBeTruthy();
    const on = adminDeps({ ...linked, enabled: true, enabled_at: '2026-12-01T00:00:00.000Z', enabled_reason: '처음 연 사유' });
    await issueStaffKey(ORG, on.d, { regulationOnly: true });
    expect(on.saved[0]).toMatchObject({ enabled: true, enabled_at: '2026-12-01T00:00:00.000Z', enabled_reason: '처음 연 사유' });
  });
  it('링크 만들기: 쓸 비서가 없으면 링크만 만들고 켜지 않는다', async () => {
    const { d, saved } = adminDeps(null);
    d.loadOrgAgents = async () => [];
    const r = await issueStaffKey(ORG, d, { regulationOnly: true });
    expect(r.enabled).toBe(false);
    expect(saved[0]).toMatchObject({ enabled: false });
  });
});

describe('관리자 — 다른 기관은 예전 그대로', () => {
  it('사유 없이 켜면 400, 링크를 만들어도 꺼진 채', async () => {
    const { d } = adminDeps(linked);
    expect(await saveStaffSettings(ORG, { enabled: true, agentIds: [RULE], dailyCap: 1000 }, d)).toMatchObject({ ok: false, status: 400 });
    const fresh = adminDeps(null);
    expect((await issueStaffKey(ORG, fresh.d)).enabled).toBe(false);
    expect(fresh.saved[0]).toMatchObject({ enabled: false });
  });
  it('보기: 저장해 둔 비서 그대로', async () => {
    const { d } = adminDeps(linked);
    const v = await loadStaffAdmin(ORG, d);
    expect(v.regulationOnly).toBe(false);
    expect(v.agentIds).toEqual([RULE]);
  });
});

describe('직원 창 — resolveStaffAccess', () => {
  const org = (over: Partial<StaffOrg> = {}): StaffOrg => ({ id: ORG, name: '협회', status: 'active', logo_url: null, theme_color: null, type: null, allowed_ips: [], ...over });
  const deps = (over: Partial<StaffAskDeps> = {}) => ({
    loadSettingsByKeyHash: async () => ({ organization_id: ORG, enabled: true, agent_ids: [RULE], daily_cap: 1000 }),
    loadOrg: async () => org({ regulation_only: true }),
    loadAgents: async (ids: string[]) => AGENTS.filter((a) => ids.includes(a.id)),
    loadOrgAgents: async () => AGENTS,
    ...over,
  });
  it('규정 비서 전용 기관 — 저장해 둔 목록이 아니라 지금 노출 중인 문서 찾기 비서 전부', async () => {
    const r = await resolveStaffAccess(KEY, null, deps());
    expect(r.ok && r.agents.map((a) => a.id)).toEqual([RULE, DUTY]);
  });
  it('규정 비서 전용 기관 — 노출 대기중으로 바꾸면 바로 빠진다, 다 빠지면 no_agent', async () => {
    const r = await resolveStaffAccess(KEY, null, deps({ loadOrgAgents: async () => [agent(RULE, '기관 규정 안내 비서', { is_published: false })] }));
    expect(r).toMatchObject({ ok: false, code: 'no_agent' });
  });
  it('다른 기관 — 고른 비서 그대로', async () => {
    const r = await resolveStaffAccess(KEY, null, deps({ loadOrg: async () => org({ regulation_only: false }) }));
    expect(r.ok && r.agents.map((a) => a.id)).toEqual([RULE]);
  });
  it('꺼져 있으면 규정 비서 전용이어도 닫힘', async () => {
    const r = await resolveStaffAccess(KEY, null, deps({ loadSettingsByKeyHash: async () => ({ organization_id: ORG, enabled: false, agent_ids: [RULE], daily_cap: 1000 }) }));
    expect(r).toMatchObject({ ok: false, code: 'closed' });
  });
});

describe('잇기', () => {
  it('운영 이음매가 regulation_only를 읽고, 라우트가 기관 값을 넘긴다', () => {
    expect(readFileSync('src/lib/staff-ask/deps.ts', 'utf8')).toMatch(/regulation_only/);
    for (const f of ['src/app/api/admin/staff-ask/route.ts', 'src/app/api/admin/staff-ask/key/route.ts']) {
      expect(readFileSync(f, 'utf8')).toMatch(/readRegulationOnly\(|readStaffOrgOptions\(/); // 0146부터 설정 라우트는 하루 상한의 최댓값도 함께 읽는다
    }
  });
});
