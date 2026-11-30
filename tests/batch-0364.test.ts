// tests/batch-0364.test.ts
// 대화의 날짜 구분선·질문 시각(2026-11-30) — 언제 물은 것인지 한국 시간으로 보인다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { dayDivider, lastKnownTime, messageTime } from '@/lib/chat-time';

describe('질문 시각', () => {
  it('한국 시간 시:분', () => {
    expect(messageTime('2026-11-30T05:07:00Z')).toBe('14:07');
    expect(messageTime('2026-11-29T15:30:00Z')).toBe('00:30');
  });
  it('모르거나 읽지 못하면 없음', () => {
    expect(messageTime(undefined)).toBeNull();
    expect(messageTime('아님')).toBeNull();
  });
});

describe('날짜 구분선', () => {
  it('첫 메시지에는 그날', () => {
    expect(dayDivider(undefined, '2026-11-30T05:07:00Z')).toBe('2026년 11월 30일 (월)');
  });
  it('같은 한국 날이면 없고, UTC로는 같은 날이어도 한국 날이 바뀌면 둔다', () => {
    expect(dayDivider('2026-11-30T01:00:00Z', '2026-11-30T05:00:00Z')).toBeNull();
    expect(dayDivider('2026-11-30T14:00:00Z', '2026-11-30T15:10:00Z')).toBe('2026년 12월 1일 (화)');
  });
  it('이 메시지 시각을 모르면 없음', () => {
    expect(dayDivider('2026-11-30T01:00:00Z', undefined)).toBeNull();
  });
  it('앞에서 시각을 아는 마지막 메시지와 견준다', () => {
    const msgs = [{ createdAt: '2026-11-29T01:00:00Z' }, {}, {}];
    expect(lastKnownTime(msgs, 2)).toBe('2026-11-29T01:00:00Z');
    expect(lastKnownTime(msgs, 0)).toBeUndefined();
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('저장된 시각을 읽고, 이번에 보낸 질문은 보낸 때로', () => {
    expect(src).toMatch(/createdAt: typeof m\.created_at === 'string' \? m\.created_at : undefined,/);
    expect(src.match(/role: 'user',\s*createdAt: new Date\(\)\.toISOString\(\)/g)?.length).toBe(3); // 직접 보내기·다시 받기·답 바로 다듬기(2026-12-01)
  });
  it('구분선과 질문 시각을 그린다', () => {
    expect(src).toMatch(/const divider = dayDivider\(lastKnownTime\(messages, index\), msg\.createdAt\);/);
    expect(src).toMatch(/const askedAt = msg\.role === 'user' \? messageTime\(msg\.createdAt\) : null;/);
    expect(src).toMatch(/\{divider && \(/);
    expect(src).toMatch(/\{askedAt && <p /);
  });
});
