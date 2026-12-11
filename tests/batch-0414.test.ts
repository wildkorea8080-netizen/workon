// 비서 표시 순서 바꾸기(2026-12-11) — 관리자 '비서 관리'의 ↑↓·맨 위로 → PUT /api/admin/agents/order → agents.display_order
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moveInList, planAgentOrder } from '@/lib/agent-order';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const D = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const OTHER = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

describe('순서 계획', () => {
  const current = [{ id: A, display_order: 0 }, { id: B, display_order: 1 }, { id: C, display_order: 2 }, { id: D, display_order: 2 }];
  it('보낸 순서로 0부터, 바뀐 것만', () => {
    const r = planAgentOrder([C, A, B, D], current);
    expect(r).toEqual({ ok: true, updates: [{ id: C, display_order: 0 }, { id: A, display_order: 1 }, { id: B, display_order: 2 }, { id: D, display_order: 3 }] });
  });
  it('보내지 않은 이 기관 비서는 지금 순서대로 뒤에(값이 겹치지 않게)', () => {
    const r = planAgentOrder([D], current);
    expect(r.ok && r.updates).toEqual([{ id: D, display_order: 0 }, { id: A, display_order: 1 }, { id: B, display_order: 2 }, { id: C, display_order: 3 }]);
  });
  it('다른 기관 id·겹친 id는 빼고, 이 기관 것이 없으면 404', () => {
    const r = planAgentOrder([OTHER, B, B, A, C, D], current);
    expect(r.ok && r.updates.map((u) => u.id)).toEqual([B, A, D]);
    expect(planAgentOrder([OTHER], current)).toMatchObject({ ok: false, status: 404 });
  });
  it('uuid가 아니면 400', () => {
    expect(planAgentOrder(['x', A], current)).toMatchObject({ ok: false, status: 400 });
    expect(planAgentOrder([5], current)).toMatchObject({ ok: false, status: 400 });
  });
});

describe('목록 옮기기', () => {
  it('맨 위로·위·아래, 범위 밖은 그대로', () => {
    expect(moveInList(['a', 'b', 'c'], 2, 'top')).toEqual(['c', 'a', 'b']);
    expect(moveInList(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveInList(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    const same = ['a', 'b'];
    expect(moveInList(same, 0, -1)).toBe(same);
    expect(moveInList(same, 1, 1)).toBe(same);
    expect(moveInList(same, 5, 'top')).toBe(same);
  });
});

describe('연결된 자리', () => {
  const route = readFileSync('src/app/api/admin/agents/order/route.ts', 'utf8');
  const ui = readFileSync('src/components/admin/AgentsManager.tsx', 'utf8');
  it('기관 전체 관리자만, 대리 접근 막음, 이 기관 비서만 바꿈', () => {
    expect(route).toContain('isAdminSession(session)');
    expect(route).toContain('session.user.isImpersonating');
    expect(route).toContain('managesWholeOrganization');
    expect(route).toContain(".eq('organization_id', scope.organizationId)");
    expect(route).toContain('readJsonObject(request)');
  });
  it('관리자 화면이 순서 바꾸기를 기관 전체 관리자에게만 보이고 전체 목록으로 저장한다', () => {
    expect(ui).toMatch(/canEditCategories && agents\.length > 1 && !orderDraft/);
    expect(ui).toContain("setTierFilter('all'); setOrderDraft(agents)");
    expect(ui).toContain("'/api/admin/agents/order'");
  });
  it('직원 목록이 표시 순서 → 이름순으로 받는다', () => {
    const agents = readFileSync('src/app/api/agents/route.ts', 'utf8');
    expect(agents).toMatch(/\.order\('display_order', \{ ascending: true \}\)\s*\.order\('name'/);
  });
});
