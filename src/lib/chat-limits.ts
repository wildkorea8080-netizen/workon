// src/lib/chat-limits.ts
// 긴 질문·긴 대화(2026-11-30) — 예전엔 질문 길이에 상한이 없고 이력은 개수(20개)로만 잘라, 보고서 원문을 통째로 붙여 넣거나
// 긴 답(이어 쓰기로 한 답이 한글 1만 자를 넘을 수 있다)이 쌓이면 모델의 입력 한도를 넘어 **그 대화의 모든 다음 질문이 오류로**
// 끝났다(이력에 긴 글이 남아 있는 한 다시 보내도 같다). 질문은 상한을 두고 긴 글은 파일로 붙이게 안내하며, 이력은 글자 수
// 예산 안에서 오래된 턴부터 덜어 낸다. 화면·서버 공용 잎 파일 — 아무것도 import하지 않는다

/** 질문 한 번의 글자 수 상한 — 쓰던 질문 저장(`DRAFT_MAX_CHARS`)과 같다 */
export const QUESTION_MAX_CHARS = 20000;

/** 상한에 가까워지면 입력창 아래에 글자 수를 보이기 시작하는 곳 */
export const QUESTION_COUNT_FROM = 16000;

/**
 * 모델에 함께 보낼 앞 대화의 글자 수 예산. 입력 한도가 가장 작은 모델(Haiku 20만 토큰 — 한글은 대략 한 글자 한 토큰)에서
 * 시스템 프롬프트(참고 문서·첨부 개요)·이번 질문·답 자리를 남긴다
 */
export const HISTORY_CHAR_BUDGET = 100000;

export function questionTooLongMessage(length: number): string {
  return `질문이 너무 깁니다(${length.toLocaleString('ko-KR')}자) — 한 번에 ${QUESTION_MAX_CHARS.toLocaleString('ko-KR')}자까지 보낼 수 있습니다. 긴 글은 파일(TXT·한글·워드)로 붙여 물어 주세요.`;
}

/**
 * 긴 글을 파일로 붙이기(2026-12-01) — 상한을 넘은 글을 직원이 메모장에 저장해 다시 올리지 않게, 입력창의 글을 TXT 첨부로 바꾼다.
 * 이름에 글자 수를 넣어 여러 번 붙여도 가른다. 내용은 입력창 글 그대로(앞뒤 공백만 뗌)
 */
export function pastedTextFile(text: string): { name: string; body: string; type: 'text/plain' } {
  const body = text.trim();
  return { name: `붙여 넣은 글(${body.length.toLocaleString('ko-KR')}자).txt`, body, type: 'text/plain' };
}

export const PASTE_AS_FILE_LABEL = '글을 파일로 붙이기';

/** 앞 대화를 덜어 내고 답한 턴의 말풍선 안내(2026-12-01) — 직원은 AI가 앞 내용을 다 본 줄 안다 */
export function historyDroppedNote(n: number): string {
  return `앞 대화가 길어 오래된 메시지 ${n.toLocaleString('ko-KR')}개는 AI가 보지 않고 답했습니다 — 처음 내용이 필요하면 새 대화에서 다시 물어 주세요.`;
}

/** 저장·이벤트에서 온 값 — 1 이상의 정수만 */
export function readHistoryDropped(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : undefined;
}

/** 서버가 받는 질문인가 — 앞뒤 공백은 세지 않는다(화면도 다듬어 보낸다) */
export function questionLength(text: string): number {
  return text.trim().length;
}

/**
 * 시간순 이력을 예산 안으로 — 오래된 메시지부터 덜고, 덜어 낸 뒤에도 사용자 메시지로 시작하게 한다.
 * 가장 최근 턴 하나가 예산을 넘으면 그것도 덜어 낸다(이번 질문은 이력이 아니라 따로 간다)
 */
export function fitHistory<T extends { role: string; content: string }>(history: T[], budget = HISTORY_CHAR_BUDGET): T[] {
  let total = history.reduce((n, m) => n + m.content.length, 0);
  let start = 0;
  while (start < history.length && (total > budget || history[start].role !== 'user')) {
    total -= history[start].content.length;
    start++;
  }
  return start === 0 ? history : history.slice(start);
}
