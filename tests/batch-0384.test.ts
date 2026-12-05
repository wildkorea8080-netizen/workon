// tests/batch-0384.test.ts
// 말풍선 id 겹침(2026-12-04, 운영 화면 점검에서 찾음) — '답변 다시 받기'·'다듬기'가 질문 말풍선을 setMessages 갱신 함수 안에서
// `Date.now()`로 만들어, 늦게 돈 그 시각이 답 말풍선 id(`Date.now() + 1`)와 같아졌다. 흘러나오는 답이 질문 말풍선까지 덮어
// 질문 자리에 답이 두 번 보였고 '질문 고쳐 묻기'가 답 글을 입력창에 넣었다
import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { localMessageId } from '@/components/chat/local-message-id';

const source = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');

describe('말풍선 id', () => {
  it('같은 시각에 만들어도 겹치지 않는다', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T11:16:00Z'));
    const ids = Array.from({ length: 50 }, () => localMessageId());
    vi.useRealTimers();
    expect(new Set(ids).size).toBe(50);
  });
  it('저장된 메시지 id(uuid)와 겹치지 않는 꼴', () => {
    expect(localMessageId()).toMatch(/^local-[0-9a-z]+-\d+$/);
  });
});

describe('대화 화면', () => {
  it('말풍선 id를 시각으로 만들지 않는다', () => {
    expect(source).not.toMatch(/Date\.now\(\)\.toString\(\)/);
    expect(source).not.toMatch(/String\(Date\.now\(\)\s*\+\s*1\)/);
  });
  it('새 말풍선을 setMessages 갱신 함수 안에서 만들지 않는다(늦게 돌아 id·시각이 어긋남)', () => {
    // 갱신 함수 안의 `{ id: 무엇(` — 미리 만든 id(assistantId 등)는 괜찮다
    expect(source).not.toMatch(/setMessages\(\s*prev\s*=>\s*\[[^\]]*\{\s*id:\s*[\w.]+\(/);
  });
});
