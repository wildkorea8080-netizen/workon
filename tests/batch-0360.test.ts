// tests/batch-0360.test.ts
// 답변 글자 수(2026-11-30) — 붙여 넣을 글(기호를 뗀 글) 그대로 센다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { charCount, charCountLabel } from '@/lib/char-count';
import { answerCharCount, answerCopy } from '@/lib/answer-copy';

describe('글자 수', () => {
  it('한글·띄어쓰기 — 공백 포함·제외', () => {
    expect(charCount('사업 B는 중단한다.')).toEqual({ withSpaces: 11, withoutSpaces: 9 });
  });
  it('줄바꿈·탭은 글자로 치지 않는다, 이모지·결합 없는 한 글자는 한 자', () => {
    expect(charCount('가\n나\r\n다\t라')).toEqual({ withSpaces: 4, withoutSpaces: 4 });
    expect(charCount('📌 고정')).toEqual({ withSpaces: 4, withoutSpaces: 3 });
    expect(charCount('')).toEqual({ withSpaces: 0, withoutSpaces: 0 });
  });
  it('보이는 글 — 천 단위 쉼표', () => {
    expect(charCountLabel({ withSpaces: 1234, withoutSpaces: 1010 })).toBe('1,234자 · 공백 빼면 1,010자');
  });
});

describe('답변은 마크다운 기호를 빼고 센다', () => {
  it('굵게·제목·목록 기호는 세지 않는다', () => {
    expect(answerCharCount('## 개요\n\n**사업 B**는 중단')).toEqual(charCount('개요\n\n사업 B는 중단'));
    // 목록 표시는 붙여 넣을 글에도 남으므로 함께 센다(붙인 뒤의 글자 수와 같게)
    expect(answerCharCount('- 하나\n- 둘')).toEqual(charCount(answerCopy('- 하나\n- 둘').text));
  });
  it('표는 칸 글만', () => {
    expect(answerCharCount('| 부서 | 예산 |\n|---|---|\n| 총무과 | 100 |').withoutSpaces).toBe('부서예산총무과100'.length);
  });
});

describe('말풍선', () => {
  const bubble = readFileSync('src/components/chat/MessageBubble.tsx', 'utf8');
  it('누를 때 세고, 센 뒤 글이 바뀌면 다시 단추', () => {
    expect(bubble).toMatch(/setCounted\(\{ of: content, label: charCountLabel\(answerCharCount\(content\)\) \}\)/);
    expect(bubble).toMatch(/counted\?\.of === content \?/);
  });
});
