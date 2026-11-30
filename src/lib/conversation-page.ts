// src/lib/conversation-page.ts
// 대화 목록 더 보기(2026-12-01) — 대화 목록은 최근 80개만 읽어, 매일 쓰는 직원은 몇 주만 지나도 그 전 대화를 목록에서
// 볼 수 없었다(찾기 글을 알 때만 찾기로 열림). 목록 끝의 '더 보기'로 다음 쪽을 이어 읽는다. 쪽은 순서 번호(offset)로
// 넘기므로 그 사이 대화가 새로 쓰이면 앞 쪽의 대화가 다시 올 수 있다 — id로 겹침을 뺀다. 화면 공용 잎 파일
/** 한 쪽에 읽을 대화 수(목록 API 상한 100 안) */
export const CONVERSATION_PAGE = 80;

/** 다음 쪽 주소 — 지금까지 읽은 수부터 */
export function conversationPageUrl(offset: number): string {
  return `/api/conversations?limit=${CONVERSATION_PAGE}&offset=${Math.max(0, offset)}&pinned=first`;
}

/** 읽은 쪽을 뒤에 잇는다 — 이미 있는 대화는 빼고 */
export function appendConversationPage<T extends { id: string }>(prev: T[], page: T[]): T[] {
  const seen = new Set(prev.map((c) => c.id));
  return [...prev, ...page.filter((c) => !seen.has(c.id))];
}

/** 한 쪽을 다 채웠으면 더 있을 수 있다 */
export function mayHaveMore(received: number): boolean {
  return received >= CONVERSATION_PAGE;
}

export const LOAD_MORE_LABEL = '이전 대화 더 보기';
export const LOAD_MORE_FAILED = '이전 대화를 지금 불러오지 못했습니다. 다시 눌러 주세요.';
