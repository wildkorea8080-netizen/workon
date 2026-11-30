// src/lib/conversation-pin.ts
// 대화 고정(2026-11-30, 0139) — 자주 다시 여는 대화를 목록 맨 위에 붙여 둔다. 화면·서버 공용 잎 파일(아무것도 import하지 않음)

/** 한 사람이 고정해 둘 수 있는 대화 수 — 넘으면 목록 위가 고정으로 차서 최근 대화가 밀린다 */
export const MAX_PINNED_CONVERSATIONS = 10;

export const PIN_LIMIT_MESSAGE = `대화는 ${MAX_PINNED_CONVERSATIONS}개까지 고정할 수 있습니다. 다른 대화의 고정을 풀고 다시 해 주세요.`;

/** 요청 몸의 `pinned` — 참·거짓이 아니면 null(고정 요청 아님) */
export function pinnedFromBody(body: unknown): boolean | null {
  if (!body || typeof body !== 'object' || !('pinned' in body)) return null;
  const v = (body as { pinned?: unknown }).pinned;
  return typeof v === 'boolean' ? v : null;
}

/** 목록을 고정한 대화(고정한 순 — 나중에 고정한 것이 위)와 나머지로 가른다 */
export function splitPinned<T extends { pinned_at?: string | null }>(list: T[]): { pinned: T[]; rest: T[] } {
  const pinned = list.filter((c) => !!c.pinned_at)
    .sort((a, b) => (a.pinned_at! < b.pinned_at! ? 1 : a.pinned_at! > b.pinned_at! ? -1 : 0));
  return { pinned, rest: list.filter((c) => !c.pinned_at) };
}
