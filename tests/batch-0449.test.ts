// 직원 바로 묻기(0143) — 기관 관리자 설정(처음엔 규정 비서 하나·켤 때 링크 필요·열쇠는 해시만)
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { issueStaffKey, loadStaffAdmin, saveStaffSettings, type StaffAdminDeps, type StaffSettingsDbRow } from '@/lib/staff-ask/admin';
import { staffKeyHash } from '@/lib/staff-ask/service';
import type { StaffAgent } from '@/lib/staff-ask/service';

const ORG = '11111111-1111-4111-8111-111111111111';
const RULE = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';
const PERSONAL = '44444444-4444-4444-8444-444444444444';

const agent = (id: string, name: string, over: Partial<StaffAgent> = {}): StaffAgent => ({
  id, name, description: null, department_id: 'd', model_id: null, system_prompt: null, organization_id: ORG, tier: 'official', visibility: 'organization',
  is_active: true, is_published: true, deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} }, ...over,
});

function deps(row: StaffSettingsDbRow | null, agents: StaffAgent[] = [agent(RULE, '기관 규정 안내 비서'), agent(OTHER, '복무 비서'), agent(PERSONAL, '내 비서', { tier: 'personal' })]) {
  const saved: StaffSettingsDbRow[] = [];
  const d: StaffAdminDeps = {
    loadSettings: async () => row,
    loadOrgAgents: async () => agents,
    countToday: async () => 7,
    countResults: async () => ({ answered: 0, noSource: 0, unfinished: 0, rejected: 0, unavailable: 0 }),
    docCounts: async () => new Map(),
    upsert: async (r) => { saved.push(r as StaffSettingsDbRow); row = { ...(row ?? {}), ...r } as StaffSettingsDbRow; },
    now: () => Date.parse('2026-12-15T03:00:00Z'),
  };
  return { d, saved };
}

describe('설정 보기', () => {
  it('처음(설정 없음) — 규정 비서 하나만 골라 둔 꼴, 고를 수 있는 것만', async () => {
    const { d } = deps(null);
    const v = await loadStaffAdmin(ORG, d);
    expect(v).toMatchObject({ enabled: false, hasKey: false, todayCount: 7, dailyCap: 1000, agentIds: [RULE], defaultMissing: false });
    expect(v.choices.map((c) => c.id)).toEqual([RULE, OTHER]);
  });
  it('규정 비서가 없는 기관 — 아무것도 고르지 않고 defaultMissing', async () => {
    const { d } = deps(null, [agent(OTHER, '복무 비서')]);
    const v = await loadStaffAdmin(ORG, d);
    expect(v.agentIds).toEqual([]);
    expect(v.defaultMissing).toBe(true);
  });
  it('저장된 설정 — 저장된 비서 그대로', async () => {
    const { d } = deps({ organization_id: ORG, enabled: true, enabled_at: 'x', enabled_reason: '시작', key_hash: 'a'.repeat(64), agent_ids: [OTHER], daily_cap: 50 });
    const v = await loadStaffAdmin(ORG, d);
    expect(v).toMatchObject({ enabled: true, hasKey: true, agentIds: [OTHER], dailyCap: 50, reason: '시작' });
  });
});

describe('설정 저장', () => {
  it('켤 때 링크(열쇠)가 없으면 409', async () => {
    const { d } = deps(null);
    expect(await saveStaffSettings(ORG, { enabled: true, reason: '시작', agentIds: [RULE] }, d)).toMatchObject({ ok: false, status: 409 });
  });
  it('규정 비서가 없는 기관에서 비서 없이 켜면 409', async () => {
    const { d } = deps({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [], daily_cap: 1000 }, [agent(OTHER, '복무 비서')]);
    const r = await saveStaffSettings(ORG, { enabled: true, reason: '시작' }, d);
    expect(r).toMatchObject({ ok: false, status: 409 });
    if (!r.ok) expect(r.message).toContain('기관 규정 안내 비서');
  });
  it('고를 수 없는 비서(나만의 비서) → 400', async () => {
    const { d } = deps({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [], daily_cap: 1000 });
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [PERSONAL] }, d)).toMatchObject({ ok: false, status: 400 });
  });
  it('켜기 — 사유·켠 때·비서·상한을 저장, 끄면 사유를 비움', async () => {
    const { d, saved } = deps({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [], daily_cap: 1000 });
    expect(await saveStaffSettings(ORG, { enabled: true, reason: '규정 안내 시작', agentIds: [RULE, OTHER], dailyCap: 300 }, d)).toMatchObject({ ok: true, switched: 'on' });
    expect(saved.at(-1)).toMatchObject({ enabled: true, enabled_reason: '규정 안내 시작', agent_ids: [RULE, OTHER], daily_cap: 300 });
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [RULE] }, d)).toMatchObject({ ok: true, switched: 'off' });
    expect(saved.at(-1)).toMatchObject({ enabled: false, enabled_reason: null, enabled_at: null });
  });
});

describe('링크 새로 만들기', () => {
  it('열쇠는 한 번만 돌려주고 DB에는 해시만, 처음이면 규정 비서 하나로', async () => {
    const { d, saved } = deps(null);
    const { key } = await issueStaffKey(ORG, d);
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(saved.at(-1)).toMatchObject({ key_hash: staffKeyHash(key), agent_ids: [RULE], enabled: false });
    expect(JSON.stringify(saved)).not.toContain(key);
  });
  it('다시 만들면 열쇠가 바뀌고 다른 설정은 그대로', async () => {
    const { d, saved } = deps({ organization_id: ORG, enabled: true, enabled_at: 'x', enabled_reason: '시작', key_hash: 'a'.repeat(64), agent_ids: [OTHER], daily_cap: 50 });
    const { key } = await issueStaffKey(ORG, d);
    expect(saved.at(-1)).toMatchObject({ key_hash: staffKeyHash(key), agent_ids: [OTHER], daily_cap: 50, enabled: true, enabled_reason: '시작' });
  });
});

describe('라우트', () => {
  it('보기·바꾸기는 기관 전체 관리자만, 바꾸기는 대리 접근 막음', () => {
    for (const f of ['src/app/api/admin/staff-ask/route.ts', 'src/app/api/admin/staff-ask/key/route.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).toContain('managesWholeOrganization');
      expect(src, f).toContain('isImpersonating');
    }
    expect(readFileSync('src/app/api/admin/staff-ask/key/route.ts', 'utf8')).toContain('/staff#k=');
  });
  it('관리자 메뉴에 직원 바로 묻기', () => {
    expect(readFileSync('src/components/admin/AdminNav.tsx', 'utf8')).toContain("href: '/admin/staff-ask'");
  });
});

describe('리뷰 고침', () => {
  it('I1 — 골라 둔 비서가 고를 수 없게 되면 보기에서 빠지고, 저장은 그 비서를 떼고 된다(창 끄기가 막히지 않음)', async () => {
    const gone = agent(OTHER, '복무 비서', { deleted_at: '2026-12-10T00:00:00Z' });
    const { d, saved } = deps({ organization_id: ORG, enabled: true, enabled_at: 'x', enabled_reason: '시작', key_hash: 'a'.repeat(64), agent_ids: [RULE, OTHER], daily_cap: 50 }, [agent(RULE, '기관 규정 안내 비서'), gone]);
    expect((await loadStaffAdmin(ORG, d)).agentIds).toEqual([RULE]);
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [RULE, OTHER] }, d)).toMatchObject({ ok: true });
    expect(saved.at(-1)?.agent_ids).toEqual([RULE]);
  });
  it('M2 — 설정 저장은 열쇠 칸을 쓰지 않는다(다른 탭에서 새로 만든 링크를 되돌리지 않음)', async () => {
    const { d, saved } = deps({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [RULE], daily_cap: 1000 });
    expect(await saveStaffSettings(ORG, { enabled: true, reason: '시작', agentIds: [RULE] }, d)).toMatchObject({ ok: true });
    expect(saved.at(-1)).not.toHaveProperty('key_hash');
  });
});

describe('첫 사용 다듬기', () => {
  it('비서를 고르지 않고 켜면 되돌린 비서 이름을 알려 준다', async () => {
    const { d } = deps({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [], daily_cap: 1000 });
    expect(await saveStaffSettings(ORG, { enabled: true, reason: '시작', agentIds: [] }, d)).toMatchObject({ ok: true, restoredAgents: ['기관 규정 안내 비서'] });
  });
  it('비서를 골라 켜면 되돌린 비서가 없다', async () => {
    const { d } = deps({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [], daily_cap: 1000 });
    const r = await saveStaffSettings(ORG, { enabled: true, reason: '시작', agentIds: [OTHER] }, d);
    expect(r.ok && r.restoredAgents).toEqual([]);
  });
  it('링크 만들기는 저장하지 않은 고침을 지우지 않는다(설정을 다시 읽지 않음)', () => {
    const src = readFileSync('src/components/admin/StaffAskPanel.tsx', 'utf8');
    const issue = src.slice(src.indexOf('const issue = '), src.indexOf('const save = '));
    expect(issue).not.toContain('load()');
    expect(issue).toContain('hasKey: true');
    expect(readFileSync('src/app/api/admin/staff-ask/route.ts', 'utf8')).toContain('restoredAgents');
  });
});

