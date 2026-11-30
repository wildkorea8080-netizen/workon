// tests/batch-0379.test.ts
// 답 바로 다듬기(2026-12-01) — 마지막 답 아래 '더 짧게'·'개조식으로'·'음슴체로'·'표로' 단추가 이어지는 질문을 보낸다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { ANSWER_REWRITES } from '@/lib/answer-rewrite';
import { FOLLOW_UP_MAX_CHARS, followUpQuery } from '@/lib/capabilities/doc-search';

describe('다듬기 지시', () => {
  it('넷이고 열쇠·이름이 겹치지 않는다', () => {
    expect(ANSWER_REWRITES.map((r) => r.label)).toEqual(['더 짧게', '개조식으로', '음슴체로', '표로']);
    expect(new Set(ANSWER_REWRITES.map((r) => r.key)).size).toBe(ANSWER_REWRITES.length);
  });
  it('지시 글은 짧은 이어지는 질문이라 앞 질문과 묶어 다시 찾는다(앞 답과 같은 근거)', () => {
    for (const r of ANSWER_REWRITES) {
      expect(r.prompt.replace(/\s/g, '').length).toBeLessThanOrEqual(FOLLOW_UP_MAX_CHARS);
      expect(followUpQuery('출장비 지급 기준은?', r.prompt)).toContain('출장비 지급 기준은?');
      expect(r.prompt).toMatch(/숫자/); // 숫자를 바꾸지 말라고 함께 이른다
    }
  });
});

describe('화면 잇기', () => {
  const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('마지막 답의 다시 받기 줄에, 오류 아닌 답에만 그린다', () => {
    const row = chat.slice(chat.indexOf('{/* 마지막 답변 다시 받기·질문 고쳐 묻기'), chat.indexOf('{redoBusy && <span role="status"'));
    expect(row).toContain('ANSWER_REWRITES.map');
    expect(row).toContain('{msg.content && !msg.error && (');
    expect(row).toContain('disabled={isLoading || redoBusy || agentBlocked}');
  });
  it('보내기는 평범한 질문과 같은 길 — 앞 답의 태그·기준일·일반 답변 여부, 입력창 글은 그대로', () => {
    const fn = chat.slice(chat.indexOf('const rewriteLastAnswer'), chat.indexOf('const sendTurn = async'));
    expect(fn).toContain("docTags: last.docTags ?? [], basisDate: last.basisDate ?? ''");
    expect(fn).toContain('last.documentsSkipped === true');
    expect(fn).not.toContain('setInputMessage');
    expect(fn).toMatch(/if \(isLoading \|\| redoBusy \|\| agentBlocked \|\| !conversationId/);
  });
});
