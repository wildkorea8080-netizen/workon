// tests/batch-0359.test.ts
// 대화 고정(2026-11-30, 0139) — 자주 다시 여는 대화를 목록 맨 위에 붙여 둔다
import { readFileSync } from 'fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PINNED_CONVERSATIONS, pinnedFromBody, splitPinned } from '@/lib/conversation-pin';

const state = vi.hoisted(() => ({
  calls: [] as unknown[][],
  pinnedCount: 0 as number | null,
  countError: null as { code: string } | null,
  updated: { id: 'c1', pinned_at: '2026-11-30T00:00:00.000Z' } as Record<string, unknown> | null,
}));
vi.mock('@/lib/auth', () => ({ getServerAuthSession: async () => ({ user: { id: 'me' } }) }));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: {
    from(table: string) {
      let head = false;
      let updating = false;
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'neq', 'not', 'is', 'order', 'range', 'limit', 'update']) {
        q[m] = (...args: unknown[]) => {
          state.calls.push([table, m, ...args]);
          if (m === 'select' && (args[1] as { head?: boolean } | undefined)?.head) head = true;
          if (m === 'update') updating = true;
          return q;
        };
      }
      const result = () => {
        if (head) return { count: state.pinnedCount, error: state.countError };
        if (updating) return { data: state.updated, error: null };
        return { data: [], error: null };
      };
      q.maybeSingle = () => Promise.resolve(result());
      q.then = (resolve: (v: unknown) => unknown) => resolve(result());
      return q;
    },
  },
}));

import { NextRequest } from 'next/server';
import { GET as listConversations } from '@/app/api/conversations/route';
import { PUT as updateConversation } from '@/app/api/conversations/[id]/route';

const put = (body: unknown) => updateConversation(
  new NextRequest('http://localhost/api/conversations/c1', { method: 'PUT', body: JSON.stringify(body) }),
  { params: { id: 'c1' } },
);

beforeEach(() => {
  state.calls = []; state.pinnedCount = 0; state.countError = null;
  state.updated = { id: 'c1', pinned_at: '2026-11-30T00:00:00.000Z' };
});

describe('고정 요청 읽기·가르기', () => {
  it('pinned는 참·거짓만', () => {
    expect(pinnedFromBody({ pinned: true })).toBe(true);
    expect(pinnedFromBody({ pinned: false })).toBe(false);
    expect(pinnedFromBody({ pinned: 'yes' })).toBeNull();
    expect(pinnedFromBody({ title: '이름' })).toBeNull();
    expect(pinnedFromBody(null)).toBeNull();
  });
  it('고정한 대화는 나중에 고정한 것부터, 나머지는 그대로', () => {
    const list = [
      { id: 'a', pinned_at: null }, { id: 'b', pinned_at: '2026-11-01' }, { id: 'c' }, { id: 'd', pinned_at: '2026-11-20' },
    ];
    const { pinned, rest } = splitPinned(list);
    expect(pinned.map((x) => x.id)).toEqual(['d', 'b']);
    expect(rest.map((x) => x.id)).toEqual(['a', 'c']);
  });
});

describe('대화 목록', () => {
  it('대화 목록 화면(?pinned=first)만 고정한 대화를 먼저', async () => {
    await listConversations(new NextRequest('http://localhost/api/conversations?limit=80&pinned=first'));
    const orders = state.calls.filter((c) => c[0] === 'conversations' && c[1] === 'order').map((c) => c[2]);
    expect(orders).toEqual(['pinned_at', 'updated_at']);
  });
  it('그 밖(첫 화면의 마지막 대화 찾기)은 최근에 쓴 순 그대로', async () => {
    await listConversations(new NextRequest('http://localhost/api/conversations?limit=1'));
    const orders = state.calls.filter((c) => c[0] === 'conversations' && c[1] === 'order').map((c) => c[2]);
    expect(orders).toEqual(['updated_at']);
  });
});

describe('고정·풀기', () => {
  it('고정은 고정한 때만 바꾼다 — 최근에 쓴 때·이름은 그대로, 내 대화만', async () => {
    const res = await put({ pinned: true });
    expect(res.status).toBe(200);
    const upd = state.calls.find((c) => c[1] === 'update')!;
    expect(Object.keys(upd[2] as object)).toEqual(['pinned_at']);
    expect(state.calls).toContainEqual(['conversations', 'eq', 'user_id', 'me']);
  });
  it(`${MAX_PINNED_CONVERSATIONS}개가 이미 고정돼 있으면 409, 못 세면 503 — 바꾸지 않는다`, async () => {
    state.pinnedCount = MAX_PINNED_CONVERSATIONS;
    expect((await put({ pinned: true })).status).toBe(409);
    state.pinnedCount = null; state.countError = { code: 'XX000' };
    expect((await put({ pinned: true })).status).toBe(503);
    expect(state.calls.some((c) => c[1] === 'update')).toBe(false);
  });
  it('풀기는 세지 않고 NULL로, 없는 대화는 404', async () => {
    const res = await put({ pinned: false });
    expect(res.status).toBe(200);
    expect(state.calls.some((c) => c[1] === 'select' && (c[3] as { head?: boolean } | undefined)?.head)).toBe(false);
    expect(state.calls.find((c) => c[1] === 'update')![2]).toEqual({ pinned_at: null });
    state.updated = null;
    expect((await put({ pinned: false })).status).toBe(404);
  });
});

describe('화면', () => {
  const src = readFileSync('src/components/layout/Sidebar.tsx', 'utf8');
  it("목록은 고정한 대화를 먼저 받고 '고정한 대화'로 맨 위에 묶는다", () => {
    // 쪽 주소는 `conversation-page.ts` 한 곳(2026-12-01 더 보기)
    expect(src).toContain('conversationPageUrl(0)');
    expect(readFileSync('src/lib/conversation-page.ts', 'utf8')).toContain('&pinned=first');
    expect(src).toMatch(/\{ label: '고정한 대화', items: pinnedList \}/);
  });
  it('서버가 바꾼 뒤에만 목록을 고친다', () => {
    expect(src).toMatch(/body: JSON\.stringify\(\{ pinned \}\)/);
    expect(src).toMatch(/if \(!res\.ok \|\| !result\?\.ok\) \{\s*showToast\(serverErrorText\(result, pinned/);
  });
});
