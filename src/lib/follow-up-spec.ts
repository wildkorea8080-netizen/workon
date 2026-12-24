/**
 * 답 뒤 이어 물을 질문(2026-12-24, A2) — 화면도 읽는 문구. 아무것도 가져오지 않는다
 * (서버 쪽 `follow-ups.ts`는 모델 표·환경 값을 읽어 화면 묶음에 넣을 수 없다).
 */
export const FOLLOW_UP_BUTTON_LABEL = '이어 물을 질문 보기';
export const FOLLOW_UP_BUTTON_HINT = '이 답을 읽고 이어서 물을 만한 질문을 AI가 제안합니다 — 누를 때마다 AI를 한 번 부릅니다(사용량에 잡힙니다)';
export const FOLLOW_UP_EMPTY_MESSAGE = '이어 물을 질문을 만들지 못했습니다.';
export const FOLLOW_UP_FAILED_MESSAGE = '이어 물을 질문을 지금 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.';

/** 고른 질문을 입력창에 넣는다 — 적어 둔 글이 있으면 덮지 않고 다음 줄에 잇는다 */
export function fillFollowUp(current: string, question: string): string {
  return current.trim() ? `${current.replace(/\s+$/, '')}\n${question}` : question;
}
