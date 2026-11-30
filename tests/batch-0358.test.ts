// tests/batch-0358.test.ts
// 쓰던 질문 잃지 않기(2026-11-30) — 입력창의 글을 대화마다 이 탭에 두고, 대화를 바꾸면 그 대화에 둔 글로
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import {
  DRAFT_MAX_AGE_MS, DRAFT_MAX_CHARS, DRAFT_MAX_COUNT, draftKey, draftOnSwitch, loadDraft, pruneDrafts, removeDraft, saveDraft,
} from '@/lib/chat-draft';

function memStore() {
  const m = new Map<string, string>();
  return {
    m,
    get length() { return m.size; },
    key: (i: number) => Array.from(m.keys())[i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

describe('열쇠', () => {
  it('사람마다·대화마다, 새 대화는 하나', () => {
    expect(draftKey('u1', 'c1')).toBe('workon:chat-draft:u1:c1');
    expect(draftKey('u1', null)).toBe('workon:chat-draft:u1:new');
    expect(draftKey('u2', 'c1')).not.toBe(draftKey('u1', 'c1'));
  });
});

describe('두고 읽기', () => {
  it('둔 글을 그대로 읽는다, 빈 글은 지운다', () => {
    const s = memStore();
    saveDraft('k', '여비 규정에서 ', 1000, s);
    expect(loadDraft('k', 2000, s)).toBe('여비 규정에서 ');
    saveDraft('k', '   ', 3000, s);
    expect(s.m.has('k')).toBe(false);
    expect(loadDraft('k', 3000, s)).toBe('');
  });
  it('하루 지난 글은 버린다, 너무 긴 글은 앞만', () => {
    const s = memStore();
    saveDraft('k', 'a', 0, s);
    expect(loadDraft('k', DRAFT_MAX_AGE_MS + 1, s)).toBe('');
    expect(s.m.has('k')).toBe(false);
    saveDraft('k', '가'.repeat(DRAFT_MAX_CHARS + 10), 0, s);
    expect(loadDraft('k', 1, s)).toHaveLength(DRAFT_MAX_CHARS);
  });
  it('꼴이 틀리거나 저장소를 못 쓰면 빈 글 — 던지지 않는다', () => {
    const s = memStore();
    s.setItem('k', '{bad');
    expect(loadDraft('k', 0, s)).toBe('');
    const broken = { ...memStore(), getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
    expect(loadDraft('k', 0, broken)).toBe('');
    expect(() => saveDraft('k', 'x', 0, broken)).not.toThrow();
    expect(loadDraft('k', 0, null)).toBe('');
    removeDraft('k', s);
  });
  it('최근 20개만 남기고 낡은 것·남의 열쇠가 아닌 것은 건드리지 않는다', () => {
    const s = memStore();
    for (let i = 0; i < DRAFT_MAX_COUNT + 3; i += 1) saveDraft(draftKey('u', `c${i}`), `글${i}`, 1000 + i, s);
    saveDraft(draftKey('u', 'old'), '옛 글', -DRAFT_MAX_AGE_MS, s);
    s.setItem('workon:chat-handoff', 'x');
    pruneDrafts(2000, s);
    const left = Array.from(s.m.keys()).filter((k) => k.startsWith('workon:chat-draft:'));
    expect(left).toHaveLength(DRAFT_MAX_COUNT);
    expect(left).not.toContain(draftKey('u', 'c0'));
    expect(left).not.toContain(draftKey('u', 'old'));
    expect(s.m.has('workon:chat-handoff')).toBe(true);
  });
});

describe('대화를 바꿀 때 보일 글', () => {
  it('다른 대화·새 대화로 바꾸면 그 대화에 둔 글 — 쓰던 글을 끌고 가지 않는다', () => {
    expect(draftOnSwitch({ hadKey: true, carry: false, current: 'A에 쓰던 글', stored: '' })).toBe('');
    expect(draftOnSwitch({ hadKey: true, carry: false, current: 'A에 쓰던 글', stored: 'B에 쓰던 글' })).toBe('B에 쓰던 글');
  });
  it('첫 질문으로 방금 만든 대화는 지금 글을 그대로', () => {
    expect(draftOnSwitch({ hadKey: true, carry: true, current: '답을 받는 동안 쓴 글', stored: '' })).toBe('답을 받는 동안 쓴 글');
  });
  it('처음 열 때 — 넘겨받은 질문이 있으면 그대로, 없으면 둔 글', () => {
    expect(draftOnSwitch({ hadKey: false, carry: false, current: '홈에서 넘긴 질문', stored: '옛 글' })).toBe('홈에서 넘긴 질문');
    expect(draftOnSwitch({ hadKey: false, carry: false, current: '', stored: '옛 글' })).toBe('옛 글');
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('사람 id와 대화로 열쇠를 정하고, 글이 바뀔 때마다 둔다', () => {
    expect(src).toMatch(/userId \? draftKey\(userId, conversationId\) : null/);
    expect(src).toMatch(/if \(draftKeyRef\.current\) saveDraft\(draftKeyRef\.current, inputMessage\);/);
  });
  it('방금 만든 대화만 쓰던 글을 옮긴다', () => {
    expect(src).toMatch(/justCreatedRef\.current = payload\.conversation_id;\s*onConversationCreated\(payload\.conversation_id\);/);
    expect(src).toMatch(/justCreatedRef\.current === conversationId/);
  });
});
