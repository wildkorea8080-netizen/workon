// src/lib/chat-instructions-spec.ts
// 내 답변 지침(2026-12-01, 0140) — 직원이 소속·직급·문체·형식을 매 질문마다 적지 않게, 한 번 적어 두면 대화 화면의 모든 질문에 붙인다.
// 화면·서버 공용 잎 파일 — 아무것도 import하지 않는다

export const CHAT_INSTRUCTIONS_MAX = 1500;

export const CHAT_INSTRUCTIONS_UNREAD = '내 답변 지침을 지금 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.';

export const CHAT_INSTRUCTIONS_PLACEHOLDER = '예: 저는 ○○시청 회계과 주무관입니다. 답은 개조식으로, 공문에 옮길 수 있는 문체로 써 주세요.';

/**
 * 저장할 글 — 줄바꿈을 맞추고 보이지 않는 서식 글자를 빼고 앞뒤 공백을 뗀다.
 * 빈 글은 ''(= 지우기), 글이 아니거나 상한을 넘으면 null
 */
export function cleanInstructions(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const text = v.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\p{Cf}/gu, '').trim();
  return text.length > CHAT_INSTRUCTIONS_MAX ? null : text;
}

const OPEN = '<staff_instructions>';
const CLOSE = '</staff_instructions>';

/** 시스템 프롬프트 끝에 붙는 글 — 비서 지시·인용 규칙이 먼저이고, 적힌 사실은 직원이 알려 준 것으로만 */
export function instructionsAddendum(text: string): string {
  const body = text.split(CLOSE).join('</staff_instructions_>');
  return [
    '[직원이 정한 답변 방식]',
    '아래는 지금 묻는 직원이 모든 대화에 적어 둔 바람(소속·직급·문체·형식 등)입니다. 답할 때 따르되, 위의 비서 지시나 자료 인용 규칙과 어긋나면 그쪽을 따르세요. 여기 적힌 소속·직급 같은 사실은 직원이 알려 준 것으로만 쓰고 근거 자료로 삼지 마세요.',
    OPEN,
    body,
    CLOSE,
  ].join('\n');
}
