// src/lib/chat-jump.ts
// 찾은 자리로 가기(2026-11-30) — 대화 목록 찾기(2026-11-28)에서 내용으로 찾은 대화를 열면 맨 아래가 열려, 긴 대화에서는
// '그때 출장 여비 답'을 다시 스크롤하며 찾아야 했다. 찾기 결과를 누르면 그 대화를 열 때 찾기 글이 든 메시지(목록에 보인
// 맞은 자리와 같은 — 가장 최근 것)로 내려가 잠깐 표시한다. 대화 열기는 주소(`/chat?conv=`)로 가므로 찾기 글은 이 탭의
// 메모리로만 넘긴다(주소에 싣지 않음). 화면 공용 잎 파일 — 아무것도 import하지 않는다

/** 대화를 고른 뒤 이 안에 그 대화가 열려야 간다 */
export const JUMP_MAX_AGE_MS = 30_000;
/** 찾은 메시지를 표시해 두는 시간 */
export const JUMP_HIGHLIGHT_MS = 4_000;

let pending: { conversationId: string; query: string; at: number } | null = null;

/** 찾기 결과를 고를 때 — 그 대화가 열리면 이 글이 든 자리로 */
export function setPendingJump(conversationId: string, query: string, now = Date.now()): void {
  const q = query.trim();
  pending = q ? { conversationId, query: q, at: now } : null;
}

/** 대화를 열 때 한 번 꺼낸다 — 다른 대화가 열렸거나 오래됐으면 버린다(남겨 두면 나중에 그 대화를 열 때 엉뚱하게 내려간다) */
export function takePendingJump(conversationId: string, now = Date.now()): string | null {
  const p = pending;
  pending = null;
  if (!p || p.conversationId !== conversationId) return null;
  return now - p.at <= JUMP_MAX_AGE_MS ? p.query : null;
}

/** 찾기 글이 든 메시지 중 가장 최근 것(서버 찾기와 같게 대소문자는 가리지 않는다). 없으면 null */
export function findJumpTarget(messages: { id: string; content: string }[], query: string): string | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].content.toLowerCase().includes(q)) return messages[i].id;
  }
  return null;
}

/** 메시지를 감싼 칸의 id */
export function jumpDomId(messageId: string): string {
  return `msg-${messageId}`;
}
