import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import type { LlmStreamEvent } from '@/lib/llm/types';

const orgRow = vi.hoisted(() => ({ data: null as Record<string, unknown> | null, error: null as { code: string } | null, columns: '' }));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: { from: () => ({ select: (c: string) => { orgRow.columns = c; return { eq: () => ({ maybeSingle: async () => ({ data: orgRow.data, error: orgRow.error }) }) }; } }) },
}));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => {}) }));

import { STAFF_ASK_DAILY_CAP, capMaxInput, effectiveDailyCap, parseStaffCapMax } from '@/lib/staff-ask/spec';
import { askStaff, staffKeyHash, type StaffAgent, type StaffAskDeps } from '@/lib/staff-ask/service';
import { loadStaffAdmin, readStaffOrgOptions, saveStaffSettings, type StaffAdminDeps } from '@/lib/staff-ask/admin';

/**
 * 2026-12-24 (0146) — 규정 비서 요금은 기관 정액 + 하루 질문 상한(100·200·400회)이다. 그런데 기관 관리자가 하루 상한을
 * 스스로 20,000까지 올릴 수 있었다. 운영자(슈퍼관리자)가 기관마다 최댓값을 정하고, 관리자는 그 안에서만 바꾼다.
 * 질문할 때도 둘 중 작은 값으로 센다 — 최댓값을 낮추면 저장된 상한이 더 커도 바로 걸린다.
 */
const KEY = 'K'.repeat(43);
const ORG = '11111111-1111-4111-8111-111111111111';
const A1 = '22222222-2222-4222-8222-222222222222';

const agent: StaffAgent = {
  id: A1, name: '기관 규정 안내 비서', description: null, department_id: 'd', model_id: null, system_prompt: null, organization_id: ORG, tier: 'official', visibility: 'organization',
  is_active: true, is_published: true, deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} },
};

describe('규칙', () => {
  it('실제로 거는 상한은 둘 중 작은 값 — 최댓값이 없으면 저장된 값', () => {
    expect(effectiveDailyCap(1000, 100)).toBe(100);
    expect(effectiveDailyCap(50, 100)).toBe(50);
    expect(effectiveDailyCap(1000, null)).toBe(1000);
    expect(effectiveDailyCap(1000, undefined)).toBe(1000);
    expect(effectiveDailyCap(1000, 0)).toBe(1000); // 틀린 값은 없는 것으로
  });
  it('운영자 입력 — null(제한 없음) 또는 1~20,000 정수', () => {
    expect(parseStaffCapMax(null)).toEqual({ ok: true, value: null });
    expect(parseStaffCapMax(100)).toEqual({ ok: true, value: 100 });
    expect(parseStaffCapMax(STAFF_ASK_DAILY_CAP.max)).toEqual({ ok: true, value: 20000 });
    for (const bad of [0, -1, 1.5, 20001, '100', true, {}]) expect(parseStaffCapMax(bad).ok).toBe(false);
  });
});

describe('질문할 때', () => {
  const run = async (dailyCap: number, capMax: number | null | undefined) => {
    const caps: number[] = [];
    const deps = {
      loadSettingsByKeyHash: async (h: string) => (h === staffKeyHash(KEY) ? { organization_id: ORG, enabled: true, agent_ids: [A1], daily_cap: dailyCap } : null),
      loadOrg: async () => ({ id: ORG, name: '협회', status: 'active', logo_url: null, theme_color: null, type: null, allowed_ips: [], ...(capMax === undefined ? {} : { staff_ask_cap_max: capMax }) }),
      loadAgents: async () => [agent],
      orgBudgetExhausted: async () => false,
      claim: async (_o: string, _a: string, _d: string, cap: number) => { caps.push(cap); return { status: 'capped' as const }; },
      passesFilter: async () => true,
      prepare: async () => null,
      resolveModel: async () => 'm',
      async *stream(): AsyncGenerator<LlmStreamEvent> {},
      finishLog: async () => {},
      logUsage: async () => {},
      now: () => Date.parse('2026-12-24T03:00:00Z'),
    } as unknown as StaffAskDeps;
    await askStaff({ key: KEY, ip: null, agentId: A1, question: '연가는?' }, deps);
    return caps;
  };
  it('저장된 상한이 더 커도 운영자가 정한 최댓값으로 센다', async () => {
    expect(await run(1000, 100)).toEqual([100]);
    expect(await run(50, 100)).toEqual([50]);
  });
  it('최댓값이 없으면(정하지 않음·옛 행) 저장된 상한 그대로', async () => {
    expect(await run(1000, null)).toEqual([1000]);
    expect(await run(1000, undefined)).toEqual([1000]);
  });
});

describe('관리자 설정', () => {
  const adminDeps = (dailyCap: number, saved: { cap?: number } = {}): StaffAdminDeps => ({
    loadSettings: async () => ({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [A1], daily_cap: dailyCap }),
    loadOrgAgents: async () => [agent],
    countToday: async () => 0,
    countResults: async () => ({ answered: 0, noSource: 0, unfinished: 0, rejected: 0, unavailable: 0 }),
    docCounts: async () => new Map(),
    upsert: async (r) => { saved.cap = r.daily_cap; },
    now: () => Date.parse('2026-12-24T03:00:00Z'),
  });
  it('최댓값을 넘는 상한은 저장하지 않는다 — 안내에 최댓값을 밝힌다', async () => {
    const saved: { cap?: number } = {};
    const r = await saveStaffSettings(ORG, { enabled: false, agentIds: [A1], dailyCap: 400 }, adminDeps(100, saved), { capMax: 100 });
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect((r as { message: string }).message).toContain('100');
    expect(saved.cap).toBeUndefined();
  });
  it('최댓값 안이면 저장한다, 최댓값이 없으면 예전처럼 20,000까지', async () => {
    const saved: { cap?: number } = {};
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [A1], dailyCap: 100 }, adminDeps(50, saved), { capMax: 100 })).toMatchObject({ ok: true });
    expect(saved.cap).toBe(100);
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [A1], dailyCap: 20000 }, adminDeps(50, saved), {})).toMatchObject({ ok: true });
  });
  it('보기 — 기관이 정한 값은 그대로, 최댓값은 따로 준다(검토에서 찾음 — 작은 값으로 바꿔 보이면 다시 저장할 때 정한 값이 덮였다)', async () => {
    const view = await loadStaffAdmin(ORG, adminDeps(1000), { capMax: 100 });
    expect(view.dailyCap).toBe(1000);
    expect(view.dailyCapMax).toBe(100);
    const free = await loadStaffAdmin(ORG, adminDeps(1000), {});
    expect([free.dailyCap, free.dailyCapMax]).toEqual([1000, 20000]);
  });
});

describe('검토에서 찾은 것', () => {
  const adminDeps = (dailyCap: number, saved: { cap?: number } = {}): StaffAdminDeps => ({
    loadSettings: async () => ({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: 'a'.repeat(64), agent_ids: [A1], daily_cap: dailyCap }),
    loadOrgAgents: async () => [agent],
    countToday: async () => 0,
    countResults: async () => ({ answered: 0, noSource: 0, unfinished: 0, rejected: 0, unavailable: 0 }),
    docCounts: async () => new Map(),
    upsert: async (r) => { saved.cap = r.daily_cap; },
    now: () => Date.parse('2026-12-24T03:00:00Z'),
  });
  it('최댓값보다 크게 정해 둔 기관 — 그 값을 그대로 다시 보내면(켜기·사유·비서만 바꿈) 저장되고 정한 값이 남는다', async () => {
    const saved: { cap?: number } = {};
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [A1], dailyCap: 400 }, adminDeps(400, saved), { capMax: 100 })).toMatchObject({ ok: true });
    expect(saved.cap).toBe(400);
  });
  it('최댓값보다 크게 정해 둔 기관도 다른 큰 값으로는 못 바꾼다', async () => {
    const saved: { cap?: number } = {};
    expect(await saveStaffSettings(ORG, { enabled: false, agentIds: [A1], dailyCap: 300 }, adminDeps(400, saved), { capMax: 100 })).toMatchObject({ ok: false, status: 400 });
    expect(saved.cap).toBeUndefined();
  });
  it('기관 값 읽기 — DB 칸의 최댓값을 그대로 넘긴다, 못 읽으면 던진다(제한 없음으로 열지 않음)', async () => {
    orgRow.error = null; orgRow.data = { regulation_only: true, staff_ask_cap_max: 200 };
    expect(await readStaffOrgOptions(ORG)).toEqual({ regulationOnly: true, capMax: 200 });
    expect(orgRow.columns).toContain('staff_ask_cap_max');
    orgRow.data = { regulation_only: false, staff_ask_cap_max: null };
    expect(await readStaffOrgOptions(ORG)).toEqual({ regulationOnly: false, capMax: null });
    orgRow.error = { code: '57014' };
    await expect(readStaffOrgOptions(ORG)).rejects.toBeTruthy();
    orgRow.error = null;
  });
  it('운영자 칸 — 빈 칸·읽히지 않는 글은 저장하지 않는다(제한이 풀리지 않게, 없애기는 따로)', () => {
    expect(capMaxInput('', 100)).toEqual({ value: null, canSave: false, invalid: false });
    expect(capMaxInput('  ', null)).toEqual({ value: null, canSave: false, invalid: false });
    expect(capMaxInput('200', 100)).toEqual({ value: 200, canSave: true, invalid: false });
    expect(capMaxInput('100', 100)).toEqual({ value: 100, canSave: false, invalid: false });
    for (const bad of ['0', '20001', '1.5', '-3', 'abc']) expect(capMaxInput(bad, 100)).toEqual({ value: null, canSave: false, invalid: true });
  });
  it('화면 — 운영자 칸은 그 판정을 쓰고, 관리자 화면은 정한 값이 최댓값보다 크면 실제로 세는 값을 알린다', () => {
    const page = readFileSync('src/app/super/organizations/[id]/page.tsx', 'utf8');
    expect(page).toContain('capMaxInput(text, saved)');
    const panel = readFileSync('src/components/admin/StaffAskPanel.tsx', 'utf8');
    expect(panel).toMatch(/dailyCap > loaded\.dailyCapMax/);
  });
  it('운영자 PATCH — 틀린 값은 400으로 돌려보내고, 전 값을 읽어 조작 기록에 남긴다', () => {
    const route = readFileSync('src/app/api/super/organizations/[id]/route.ts', 'utf8');
    expect(route).toMatch(/capMax && !capMax\.ok\) return NextResponse\.json\([^)]*\{ status: 400 \}/);
    expect(route).toMatch(/\.select\('[^']*staff_ask_cap_max[^']*'\)/);
  });
});

describe('소스', () => {
  it('마이그레이션 0146 — 칸 하나, 1~20,000 CHECK, 여러 번 적용해도 안전', () => {
    const sql = readFileSync('supabase/migrations/0146_staff_ask_cap_max.sql', 'utf8');
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS staff_ask_cap_max integer/);
    expect(sql).toMatch(/staff_ask_cap_max BETWEEN 1 AND 20000/);
  });
  it('직원 창·관리자 라우트가 기관의 최댓값을 읽어 넘긴다', () => {
    expect(readFileSync('src/lib/staff-ask/deps.ts', 'utf8')).toContain('staff_ask_cap_max');
    const route = readFileSync('src/app/api/admin/staff-ask/route.ts', 'utf8');
    expect(route.match(/readStaffOrgOptions\(actor\.organizationId\)/g)?.length).toBe(2);
  });
  it('운영자만 바꾼다 — 슈퍼관리자 기관 고치기가 받고 조작 기록에 남긴다, 화면에 칸이 있다', () => {
    const route = readFileSync('src/app/api/super/organizations/[id]/route.ts', 'utf8');
    expect(route).toContain('parseStaffCapMax(');
    expect(route).toContain('updateData.staff_ask_cap_max');
    expect(readFileSync('src/app/super/organizations/[id]/page.tsx', 'utf8')).toContain('staff_ask_cap_max');
  });
  it('관리자 화면은 최댓값을 보이고 입력 칸의 max로 쓴다', () => {
    const panel = readFileSync('src/components/admin/StaffAskPanel.tsx', 'utf8');
    expect(panel).toContain('dailyCapMax');
    expect(panel).toMatch(/max=\{loaded\.dailyCapMax\}/);
  });
});
