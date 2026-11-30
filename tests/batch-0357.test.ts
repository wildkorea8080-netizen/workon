// tests/batch-0357.test.ts
// 답변 일부로 이어 묻기(2026-11-29) — 고른 글을 인용(`> `)으로 입력창에 넣는다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { insertQuote, QUOTE_MAX_CHARS, quoteBlock, selectedTextWithin } from '@/lib/chat-quote';

const inside = { id: 'in' };
const outside = { id: 'out' };
const root = { contains: (n: never) => (n as unknown) === inside };
const sel = (over: Partial<{ isCollapsed: boolean; rangeCount: number; anchorNode: unknown; focusNode: unknown; text: string }>) => ({
  isCollapsed: false, rangeCount: 1, anchorNode: inside, focusNode: inside, ...over, toString: () => over.text ?? ' 사업 B는 중단한다. ',
});

describe('고른 글 읽기', () => {
  it('이 답변 안에서 고른 글만', () => {
    expect(selectedTextWithin(sel({}), root)).toBe('사업 B는 중단한다.');
  });
  it('다른 말풍선에 걸치거나, 고르지 않았거나, 범위가 없으면 빈 글', () => {
    expect(selectedTextWithin(sel({ focusNode: outside }), root)).toBe('');
    expect(selectedTextWithin(sel({ anchorNode: outside }), root)).toBe('');
    expect(selectedTextWithin(sel({ isCollapsed: true }), root)).toBe('');
    expect(selectedTextWithin(sel({ rangeCount: 0 }), root)).toBe('');
    expect(selectedTextWithin(null, root)).toBe('');
    expect(selectedTextWithin(sel({}), null)).toBe('');
  });
});

describe('인용 꼴', () => {
  it('줄마다 > , 빈 줄은 하나로', () => {
    expect(quoteBlock('첫째 문단\r\n\r\n\r\n둘째 문단  \n셋째')).toBe('> 첫째 문단\n>\n> 둘째 문단\n> 셋째');
  });
  it('길면 앞 1,500자만', () => {
    const q = quoteBlock('가'.repeat(QUOTE_MAX_CHARS + 50));
    expect(q).toBe(`> ${'가'.repeat(QUOTE_MAX_CHARS)}…`);
  });
  it('빈 글은 넣지 않는다', () => {
    expect(quoteBlock('  \n ')).toBe('');
    expect(insertQuote('적어 둔 질문', '   ')).toBe('적어 둔 질문');
  });
  it('입력창 — 비었으면 인용만, 적은 글이 있으면 그 뒤에, 끝에 이어 적을 자리', () => {
    expect(insertQuote('', '사업 B')).toBe('> 사업 B\n\n');
    expect(insertQuote('이 부분을 개조식으로  ', '사업 B')).toBe('이 부분을 개조식으로\n\n> 사업 B\n\n');
  });
});

describe('화면', () => {
  const bubble = readFileSync('src/components/chat/MessageBubble.tsx', 'utf8');
  const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('말풍선 본문에서 고르면 단추를 띄우고, 누르기 전에 고르기가 풀리지 않게 막는다', () => {
    expect(bubble).toMatch(/selectedTextWithin\(sel, bodyRef\.current\)/);
    expect(bubble).toMatch(/onMouseUp=\{onQuote \? readSelection : undefined\}/);
    expect(bubble).toMatch(/onMouseDown=\{\(e\) => e\.preventDefault\(\)\}/);
  });
  it('답변 말풍선에만 — 오류·거절 안내에는 없다', () => {
    expect(chat).toMatch(/onQuote=\{msg\.role === 'assistant' && !msg\.error && !msg\.refusal \? quoteIntoInput : undefined\}/);
    expect(chat).toMatch(/setInputMessage\(\(cur\) => insertQuote\(cur, text\)\)/);
  });
});
