// tests/batch-0361.test.ts
// 다른 탭에서 답을 기다릴 때(2026-11-30) — 이 탭이 가려져 있는 동안 답이 끝나면 탭 제목으로 알린다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { baseTitle, signalAnswerFinished, TAB_DONE_MARK, TAB_ERROR_MARK } from '@/lib/tab-signal';

function fakeDoc(hidden: boolean, title = 'AI 업무도우미') {
  const listeners = new Set<() => void>();
  return {
    hidden,
    title,
    listeners,
    addEventListener: (_t: 'visibilitychange', fn: () => void) => { listeners.add(fn); },
    removeEventListener: (_t: 'visibilitychange', fn: () => void) => { listeners.delete(fn); },
    show() { this.hidden = false; for (const fn of Array.from(listeners)) fn(); },
  };
}

describe('탭 제목 알림', () => {
  it('보고 있는 탭이면 아무것도 하지 않는다', () => {
    const doc = fakeDoc(false);
    signalAnswerFinished(false, doc);
    expect(doc.title).toBe('AI 업무도우미');
    expect(doc.listeners.size).toBe(0);
  });
  it('가려진 탭이면 완료 표시, 다시 보면 원래 제목', () => {
    const doc = fakeDoc(true);
    signalAnswerFinished(false, doc);
    expect(doc.title).toBe(`${TAB_DONE_MARK}AI 업무도우미`);
    doc.show();
    expect(doc.title).toBe('AI 업무도우미');
    expect(doc.listeners.size).toBe(0);
  });
  it('실패면 오류 표시, 표시를 겹쳐 달지 않는다', () => {
    const doc = fakeDoc(true);
    signalAnswerFinished(false, doc);
    signalAnswerFinished(true, doc);
    expect(doc.title).toBe(`${TAB_ERROR_MARK}AI 업무도우미`);
    expect(baseTitle(`${TAB_ERROR_MARK}${TAB_DONE_MARK}제목`)).toBe('제목');
    doc.show();
    expect(doc.title).toBe('AI 업무도우미');
  });
  it('그 사이 화면이 제목을 바꿨으면 건드리지 않는다, 문서가 없으면 조용히', () => {
    const doc = fakeDoc(true);
    signalAnswerFinished(false, doc);
    doc.title = '새 화면';
    doc.show();
    expect(doc.title).toBe('새 화면');
    expect(() => signalAnswerFinished(false, undefined)()).not.toThrow();
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it("'done'을 받았을 때만 완료, 끝나면 언제나 부른다", () => {
    expect(src).toMatch(/name === 'done'\) \{\s*finishedOk = true;/);
    expect(src).toMatch(/setStopState\('idle'\);\s*signalAnswerFinished\(!finishedOk\);/);
  });
});
