// tests/batch-0367.test.ts
// 긴 질문·긴 대화(2026-11-30) — 질문은 상한을 두고, 이력은 글자 수 예산 안에서 오래된 턴부터 던다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import {
  fitHistory, HISTORY_CHAR_BUDGET, QUESTION_COUNT_FROM, QUESTION_MAX_CHARS, questionLength, questionTooLongMessage,
} from '@/lib/chat-limits';
import { DRAFT_MAX_CHARS } from '@/lib/chat-draft';
import { trimHistory } from '@/lib/assistant/history';

const msg = (role: 'user' | 'assistant', n: number, ch = '가') => ({ role, content: ch.repeat(n) });

describe('질문 길이', () => {
  it('상한은 쓰던 질문 저장과 같고, 글자 수는 앞뒤 공백을 빼고 센다', () => {
    expect(QUESTION_MAX_CHARS).toBe(DRAFT_MAX_CHARS);
    expect(QUESTION_COUNT_FROM).toBeLessThan(QUESTION_MAX_CHARS);
    expect(questionLength('  가나다 \n')).toBe(3);
  });
  it('안내는 글자 수와 파일로 붙이는 길을 말한다', () => {
    expect(questionTooLongMessage(25000)).toBe('질문이 너무 깁니다(25,000자) — 한 번에 20,000자까지 보낼 수 있습니다. 긴 글은 파일(TXT·한글·워드)로 붙여 물어 주세요.');
  });
});

describe('fitHistory', () => {
  it('예산 안이면 그대로', () => {
    const h = [msg('user', 10), msg('assistant', 10)];
    expect(fitHistory(h, 100)).toBe(h);
  });
  it('넘으면 오래된 턴부터 덜고, 사용자 메시지로 시작한다', () => {
    const h = [msg('user', 30, 'a'), msg('assistant', 30, 'b'), msg('user', 30, 'c'), msg('assistant', 30, 'd')];
    expect(fitHistory(h, 70).map((m) => m.content[0])).toEqual(['c', 'd']);
    // 질문만 덜면 답으로 시작하므로 답까지 던다
    expect(fitHistory(h, 100).map((m) => m.content[0])).toEqual(['c', 'd']);
  });
  it('가장 최근 턴도 예산을 넘으면 모두 던다', () => {
    expect(fitHistory([msg('user', 10), msg('assistant', 500)], 100)).toEqual([]);
  });
  it('trimHistory가 예산을 건다 — 옛 긴 글이 남은 대화도 다음 질문이 간다', () => {
    const newestFirst = [
      { role: 'assistant', content: '최근 답' }, { role: 'user', content: '최근 질문' },
      { role: 'assistant', content: '옛 답' }, { role: 'user', content: '가'.repeat(HISTORY_CHAR_BUDGET) },
    ];
    expect(trimHistory(newestFirst)).toEqual([{ role: 'user', content: '최근 질문' }, { role: 'assistant', content: '최근 답' }]);
  });
});

describe('잇기', () => {
  const prepare = readFileSync('src/lib/assistant/prepare.ts', 'utf8');
  const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('서버는 입력형 앱이 아닌 질문만 상한으로 거절한다', () => {
    expect(prepare).toContain('if (!appStepInputs && questionLength(message) > QUESTION_MAX_CHARS) return reject(questionTooLongMessage(questionLength(message)), 400);');
  });
  it('화면은 보내기 전에 막고 글자 수를 보인다', () => {
    expect(chat).toContain('if (questionTooLong) return;');
    // 쓸 수 없는 비서의 대화(2026-12-01 `agentBlocked`)도 보내기 단추를 막는다
    expect(chat).toMatch(/fileAttach\.busy \|\|\s*questionTooLong \|\|\s*agentBlocked\s*\}/);
    expect(chat).toContain('questionChars >= QUESTION_COUNT_FROM');
  });
});
