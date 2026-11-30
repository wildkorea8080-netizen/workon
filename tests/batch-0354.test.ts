// tests/batch-0354.test.ts
// 자주 쓰는 문구(2026-11-29, 0138) — 직원이 자주 치는 지시를 저장해 두고 대화 입력창에 넣는다. 본인 것만
import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
import { addSavedPrompt, deleteSavedPrompt, listSavedPrompts } from '@/lib/saved-prompts';
import { cleanPromptBody, cleanPromptTitle, insertPrompt, SAVED_PROMPT_MAX } from '@/lib/saved-prompts-spec';
import { API_ROUTES } from '@/lib/api-route-ids';

const owner = { userId: 'u1', organizationId: 'o1' };

function fakeDb(result: Record<string, unknown>) {
  const calls: unknown[][] = [];
  const q: Record<string, unknown> = {};
  for (const n of ['select', 'eq', 'order', 'limit', 'insert', 'delete', 'single']) {
    q[n] = (...args: unknown[]) => { calls.push([n, ...args]); return q; };
  }
  q.then = (res: (v: unknown) => void) => res(result);
  return { db: { from: (t: string) => { calls.push(['from', t]); return q; } }, calls };
}

describe('다듬기', () => {
  it('이름은 공백·보이지 않는 글자를 정리하고 1~40자만', () => {
    expect(cleanPromptTitle('  음슴체로​  바꾸기 ')).toBe('음슴체로 바꾸기');
    expect(cleanPromptTitle('   ')).toBeNull();
    expect(cleanPromptTitle('가'.repeat(41))).toBeNull();
    expect(cleanPromptTitle(3)).toBeNull();
  });
  it('글은 줄바꿈을 남기고 제어 글자를 빼며 1~4,000자만', () => {
    expect(cleanPromptBody('  아래 글을\r\n음슴체로\u0007 바꿔 줘  ')).toBe('아래 글을\n음슴체로 바꿔 줘');
    expect(cleanPromptBody('\n\n')).toBeNull();
    expect(cleanPromptBody('a'.repeat(4001))).toBeNull();
  });
  it('넣기 — 빈 입력창이면 그대로, 적은 글이 있으면 줄을 바꿔 뒤에', () => {
    expect(insertPrompt('', '음슴체로 바꿔 줘')).toBe('음슴체로 바꿔 줘');
    expect(insertPrompt('회의 결과 정리  ', '음슴체로')).toBe('회의 결과 정리\n음슴체로');
  });
});

describe('저장소', () => {
  it('목록은 본인·기관으로 거른다', async () => {
    const { db, calls } = fakeDb({ data: [{ id: 'p1', title: 'a', body: 'b', created_at: 't' }], error: null });
    expect(await listSavedPrompts(owner, db as never)).toHaveLength(1);
    expect(calls).toEqual(expect.arrayContaining([['eq', 'user_id', 'u1'], ['eq', 'organization_id', 'o1'], ['limit', SAVED_PROMPT_MAX]]));
  });
  it('못 읽으면 던진다', async () => {
    const { db } = fakeDb({ data: null, error: { code: '57014' } });
    await expect(listSavedPrompts(owner, db as never)).rejects.toBeTruthy();
  });
  it('50개가 차 있으면 넣지 않는다', async () => {
    const { db, calls } = fakeDb({ count: SAVED_PROMPT_MAX, error: null });
    expect(await addSavedPrompt(owner, { title: 'a', body: 'b' }, db as never)).toEqual({ ok: false, reason: 'full' });
    expect(calls.some((c) => c[0] === 'insert')).toBe(false);
  });
  it('같은 이름(23505)은 duplicate, 못 세면 던진다', async () => {
    let n = 0;
    const db = { from: () => { const q: Record<string, unknown> = {}; for (const k of ['select', 'eq', 'insert', 'single']) q[k] = () => q;
      q.then = (res: (v: unknown) => void) => res(n++ === 0 ? { count: 1, error: null } : { data: null, error: { code: '23505' } }); return q; } };
    expect(await addSavedPrompt(owner, { title: 'a', body: 'b' }, db as never)).toEqual({ ok: false, reason: 'duplicate' });
    const { db: broken } = fakeDb({ count: null, error: { code: 'XX000' } });
    await expect(addSavedPrompt(owner, { title: 'a', body: 'b' }, broken as never)).rejects.toBeTruthy();
  });
  it('지우기는 내 것만 — 지운 줄이 없으면 not_found', async () => {
    const { db, calls } = fakeDb({ data: [], error: null });
    expect(await deleteSavedPrompt(owner, 'p1', db as never)).toBe('not_found');
    expect(calls).toEqual(expect.arrayContaining([['eq', 'id', 'p1'], ['eq', 'user_id', 'u1'], ['eq', 'organization_id', 'o1']]));
    const { db: ok } = fakeDb({ data: [{ id: 'p1' }], error: null });
    expect(await deleteSavedPrompt(owner, 'p1', ok as never)).toBe('ok');
  });
});

describe('라우트·화면·마이그레이션', () => {
  it('라우트 — 로그인·대리 접근 막기·못 읽으면 503·목록에 있다', () => {
    const list = readFileSync('src/app/api/my/prompts/route.ts', 'utf8');
    const one = readFileSync('src/app/api/my/prompts/[id]/route.ts', 'utf8');
    for (const src of [list, one]) {
      expect(src).toMatch(/actorScopeOr503\(session\)/);
      expect(src).toMatch(/isImpersonating/);
      expect(src).toMatch(/, 503\)/);
    }
    expect(list).toMatch(/readJsonObject\(request\)/);
    expect(API_ROUTES).toEqual(expect.arrayContaining(['my/prompts', 'my/prompts/[id]']));
  });
  it('화면 — 입력창에 붙고, 서버가 지운 것만 빼며, 못 읽으면 "없음"으로 보이지 않는다', () => {
    const ui = readFileSync('src/components/chat/SavedPromptPicker.tsx', 'utf8');
    expect(ui).toMatch(/if \(!r\.ok\) \{ setError\(serverErrorText/);
    expect(ui).toMatch(/\{unread \? null : prompts === null/);
    expect(readFileSync('src/components/chat/ChatInterface.tsx', 'utf8')).toMatch(/<SavedPromptPicker disabled=\{false\} current=\{inputMessage\}/); // 답을 받는 동안에도 넣기(2026-12-01)
  });
  it('탈퇴 처리가 지우고, 표는 RLS를 켜고 공개 키 권한을 거둔다', () => {
    expect(readFileSync('src/lib/user-withdrawal.ts', 'utf8')).toMatch(/from\('saved_prompts'\)\.delete\(\)\.eq\('user_id', userId\)/);
    const sql = readFileSync('supabase/migrations/0138_saved_prompts.sql', 'utf8');
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(sql).toMatch(/REVOKE ALL ON public\.saved_prompts FROM anon/);
  });
});
