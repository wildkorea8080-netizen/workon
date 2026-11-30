// tests/batch-0371.test.ts
// 대화 목록 더 보기(2026-12-01) — 최근 80개 뒤의 대화도 목록에서 이어 읽는다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { appendConversationPage, CONVERSATION_PAGE, conversationPageUrl, mayHaveMore } from '@/lib/conversation-page';

describe('쪽 넘기기', () => {
  it('주소는 지금까지 읽은 수부터, 고정한 대화 먼저(첫 쪽과 같은 순서)', () => {
    expect(conversationPageUrl(0)).toBe('/api/conversations?limit=80&offset=0&pinned=first');
    expect(conversationPageUrl(160)).toBe('/api/conversations?limit=80&offset=160&pinned=first');
    expect(conversationPageUrl(-5)).toContain('offset=0');
    expect(CONVERSATION_PAGE).toBeLessThanOrEqual(100); // 목록 API 상한
  });
  it('뒤에 잇되 그 사이 밀려 다시 온 대화는 뺀다', () => {
    const prev = [{ id: 'a' }, { id: 'b' }];
    expect(appendConversationPage(prev, [{ id: 'b' }, { id: 'c' }])).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  });
  it('한 쪽을 다 채웠을 때만 더 있을 수 있다', () => {
    expect(mayHaveMore(80)).toBe(true);
    expect(mayHaveMore(79)).toBe(false);
    expect(mayHaveMore(0)).toBe(false);
  });
});

describe('대화 목록', () => {
  const src = readFileSync('src/components/layout/Sidebar.tsx', 'utf8');
  it('첫 쪽과 다음 쪽이 같은 주소 규칙을 쓰고, 처음부터 다시 읽으면 읽는 중이던 쪽을 버린다', () => {
    expect(src).toContain('fetchOkJson<{ data?: Conversation[] }>(conversationPageUrl(0))');
    expect(src).toContain('conversationPageUrl(conversations.length)');
    expect(src).toMatch(/if \(!pageGate\.current\.isLatest\(ticket\)\) return;/);
  });
  it('찾기 중에는 더 보기를 숨기고, 못 읽으면 알린다(앞 목록은 그대로)', () => {
    expect(src).toContain('{!serverSearch && !loading && hasMore && (');
    expect(src).toMatch(/if \(!result\) \{ setMoreFailed\(true\); return; \}/);
  });
});
