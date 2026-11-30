// tests/batch-0377.test.ts
// 로그인이 끝난 뒤 보낸 질문(2026-12-01) — 401이면 질문을 입력창에 되돌리고 까닭과 '다시 로그인'을 보인다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { questionToRestore, sessionEndedText } from '@/lib/session-ended';

describe('session-ended', () => {
  it('서버가 준 까닭 뒤에 되돌렸다고 덧붙인다', () => {
    expect(sessionEndedText('비밀번호가 바뀌었습니다. 새 비밀번호로 다시 로그인해 주세요.', true))
      .toBe('비밀번호가 바뀌었습니다. 새 비밀번호로 다시 로그인해 주세요. 보내려던 질문은 입력창에 되돌려 두었습니다 — 다시 로그인한 뒤 이 대화를 열어 보내 주세요.');
    expect(sessionEndedText(undefined, false)).toBe('로그인이 끝났습니다. 다시 로그인해 주세요.');
  });
  it('그사이 적은 글은 덮지 않는다', () => {
    expect(questionToRestore('', '출장 여비는?')).toBe('출장 여비는?');
    expect(questionToRestore('다음 질문', '출장 여비는?')).toBeNull();
    expect(questionToRestore('', '  ')).toBeNull();
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('스트림 전 401이면 되돌리고, 다시 보내기 대신 다시 로그인', () => {
    expect(src).toMatch(/if \(res\.status === 401\) \{\s*const restore = questionToRestore\(inputRef\.current, req\.message\);\s*if \(restore !== null\) setInputMessage\(restore\);\s*failedRequestRef\.current = null;/);
    expect(src).toContain('error: sessionEndedText(result?.error?.message, restore !== null),');
    expect(src).toContain('{msg.role === \'assistant\' && msg.sessionEnded && index === messages.length - 1 && (');
    expect(src).toContain('<a href="/login"');
  });
});
