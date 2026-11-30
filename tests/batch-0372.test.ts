// tests/batch-0372.test.ts
// 대화 여러 개 지우기(2026-12-01) — 골라 한 번에, 지우기는 대화 하나 지우기와 같은 API로 하나씩
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { bulkAskText, bulkResultText, deleteMany, MAX_BULK_DELETE, toggleChoice } from '@/lib/conversation-bulk';

describe('toggleChoice', () => {
  it('넣고 빼고, 상한에서는 더 넣지 않는다', () => {
    let s = toggleChoice(new Set(), 'a');
    expect([...s]).toEqual(['a']);
    s = toggleChoice(s, 'a');
    expect(s.size).toBe(0);
    const full = new Set(Array.from({ length: MAX_BULK_DELETE }, (_, i) => `c${i}`));
    expect(toggleChoice(full, 'new').has('new')).toBe(false);
    expect(toggleChoice(full, 'c0').has('c0')).toBe(false); // 빼기는 된다
  });
});

describe('deleteMany', () => {
  it('차례로 지우고, 실패·예외가 있어도 나머지를 이어 지운다', async () => {
    const calls: string[] = [];
    const progress: string[] = [];
    const r = await deleteMany(['a', 'b', 'c'], async (id) => {
      calls.push(id);
      if (id === 'b') return false;
      if (id === 'c') throw new Error('끊김');
      return true;
    }, (d, t) => progress.push(`${d}/${t}`));
    expect(calls).toEqual(['a', 'b', 'c']);
    expect(r).toEqual({ deleted: ['a'], failed: ['b', 'c'] });
    expect(progress).toEqual(['1/3', '2/3', '3/3']);
  });
});

describe('문구', () => {
  it('묻기는 되돌릴 수 없음을, 결과는 다 지웠으면 없음', () => {
    expect(bulkAskText(3)).toContain('3개');
    expect(bulkAskText(3)).toContain('되돌릴 수 없습니다');
    expect(bulkResultText(3, 0)).toBeNull();
    expect(bulkResultText(2, 1)).toContain('2개를 지웠고 1개는 지우지 못했습니다');
    expect(bulkResultText(0, 2)).toContain('지우지 못했습니다(2개)');
  });
});

describe('대화 목록', () => {
  const src = readFileSync('src/components/layout/Sidebar.tsx', 'utf8');
  it('대화 하나 지우기와 같은 API를 부르고, 서버가 지운 것만 목록에서 뺀다', () => {
    expect(src).toContain("requestJson(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })");
    expect(src).toContain('patchLists(prev => prev.filter(c => !gone.has(c.id)));');
    expect(src).toContain('setChosen(new Set(failed));');
    expect(src).toContain('if (selectedConversationId && gone.has(selectedConversationId)) onNewConversation();');
  });
  it('지우기 전에 한 번 더 묻고, 고르는 동안은 누르면 고르기(대화를 열지 않음)·손잡이 숨김', () => {
    expect(src).toContain('onClick={() => setBulkAsk(true)}');
    expect(src).toContain('{bulkAsk && <p role="alert" className="text-red-700">{bulkAskText(chosen.size)}</p>}');
    expect(src.match(/onSelect=\{choosing \? \(\) => \{ setBulkAsk\(false\); setChosen\(prev => toggleChoice\(prev, c\.id\)\); \}/g)?.length).toBe(2);
    expect(src).toContain('{!isRenaming && !choosing && (');
  });
});
