// tests/batch-0374.test.ts
// 답을 받는 동안 다음 질문 적기(2026-12-01) — 입력창은 열어 두고 보내기만 막는다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
const textarea = src.slice(src.indexOf('<textarea'), src.indexOf('/>', src.indexOf('<textarea')));

describe('대화 입력창', () => {
  it('답을 받는 동안에도 막지 않고 안내만 바꾼다', () => {
    // 막는 것은 쓸 수 없는 비서의 대화뿐(2026-12-01 `agentBlocked`) — 답을 받는 동안은 막지 않는다
    expect(textarea).not.toMatch(/disabled=\{[^}]*isLoading/);
    expect(textarea).toContain('isLoading ? ANSWER_WAIT_PLACEHOLDER :');
    expect(src).toContain("export const ANSWER_WAIT_PLACEHOLDER = '답을 받는 동안 다음 질문을 적어 둘 수 있습니다 — 보내기는 답이 끝난 뒤에';");
  });
  it('보내기는 그대로 막는다 — Enter(같은 함수)·단추 모두', () => {
    expect(src).toMatch(/if \(\(!inputMessage\.trim\(\) && pendingImages\.length === 0 && fileIds\.length === 0\) \|\| isLoading\) return;/);
    expect(src).toMatch(/fileAttach\.readyIds\.length === 0\) \|\|\s*isLoading \|\|/);
  });
  it('자주 쓰는 문구도 답을 받는 동안 넣을 수 있다(넣기만 하고 보내지 않음)', () => {
    expect(src).toContain('<SavedPromptPicker disabled={false} current={inputMessage}');
  });
});
