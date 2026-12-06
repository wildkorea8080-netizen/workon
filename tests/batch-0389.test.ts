// tests/batch-0389.test.ts
// 검토할 업무 작업(2026-12-05) — 업무 작업에 검토 역할로 함께하는 사람(팀장)이 초안이 검토를 기다리는 것을 알 길이 없었다
// (운영 메일은 실패 중). 업무 틀 사이드바 '확인할 일'에 보인다
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
import { loadMyAttention } from '@/lib/my-attention';
import { attentionItems } from '@/lib/my-attention-spec';

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const actor = { userId: 'u1', isAdmin: false, departmentId: 'd1', organizationId: 'o1', visibleDepartmentIds: ['d1'], managedDepartmentIds: [], managesWholeOrganization: false };

function fakeDb(results: Record<string, unknown>) {
  const calls: Record<string, unknown[][]> = {};
  const chain = (table: string) => {
    const q: Record<string, unknown> = {};
    let due = false;
    for (const n of ['select', 'eq', 'gte', 'limit', 'in', 'is', 'lte', 'not', 'order']) q[n] = (...args: unknown[]) => { if (n === 'lte') due = true; (calls[`${table}${due ? ':due' : ''}.${n}`] ??= []).push(args); return q; };
    // (2026-12-06) 기한이 다가온 업무 작업(lte가 붙은 읽기)은 따로 — 정하지 않으면 빈 결과
    q.then = (res: (v: unknown) => void) => res(due ? results['work_tasks:due'] ?? { data: [], error: null } : results[table] ?? { data: [], error: null });
    return q;
  };
  return { db: { from: (t: string) => chain(t) }, calls };
}

describe('줄 만들기', () => {
  it('하나면 그 작업으로, 여럿이면 검토 필요 거르기로', () => {
    const base = { approvalsByAgent: [], pausedSchedules: 0, officialRequests: 0 };
    expect(attentionItems({ ...base, reviewTaskIds: [] })).toEqual([]);
    expect(attentionItems({ ...base, reviewTaskIds: [T1] })).toEqual([{ key: 'review_tasks', count: 1, label: '검토할 업무 작업', href: `/tasks/${T1}` }]);
    expect(attentionItems({ ...base, reviewTaskIds: [T1, T2] })[0]).toMatchObject({ count: 2, href: '/tasks?status=needs_review' });
  });
});

describe('읽기', () => {
  it('내가 검토 역할인 작업 중 검토를 기다리는 것만 센다', async () => {
    const { db, calls } = fakeDb({
      work_task_members: { data: [{ task_id: T1 }, { task_id: T2 }], error: null },
      work_tasks: { data: [{ id: T2 }], error: null },
    });
    const items = await loadMyAttention(actor as never, Date.now(), db as never);
    expect(items).toEqual([{ key: 'review_tasks', count: 1, label: '검토할 업무 작업', href: `/tasks/${T2}` }]);
    expect(calls['work_task_members.eq']).toEqual(expect.arrayContaining([['user_id', 'u1'], ['organization_id', 'o1'], ['role', 'reviewer']]));
    expect(calls['work_tasks.in']).toEqual([['id', [T1, T2]]]);
    expect(calls['work_tasks.eq']).toEqual(expect.arrayContaining([['organization_id', 'o1'], ['status', 'needs_review']]));
  });
  it('검토 역할이 없으면 작업을 읽지 않고, 못 읽으면 던진다', async () => {
    const none = fakeDb({});
    expect(await loadMyAttention(actor as never, Date.now(), none.db as never)).toEqual([]);
    expect(none.calls['work_tasks.in']).toBeUndefined();
    const broken = fakeDb({ work_task_members: { data: [{ task_id: T1 }], error: null }, work_tasks: { data: null, error: { code: '57014' } } });
    await expect(loadMyAttention(actor as never, Date.now(), broken.db as never)).rejects.toBeTruthy();
  });
});
