// src/lib/stream-cut.ts
// 끊긴 답 불러오기(2026-11-30) — 기관 프록시·와이파이가 긴 답(SSE)의 연결을 끊으면 화면에는 받은 데까지만 남고,
// 서버는 답을 끝까지 만들어 저장한다(연결이 끊겨도 멈추지 않음). 예전엔 읽기가 'done' 없이 끝나면 아무 표시 없이
// 잘린 답이 다 된 답처럼 남았고(던지면 '네트워크 오류'만), 직원이 같은 질문을 다시 보내 같은 턴이 두 번 쌓였다.
// 이제 끊김을 알리고 저장된 답(meta의 답 id)이 대화에 생기면 불러온다.
// 아무것도 import하지 않는 잎 파일

export const STREAM_CUT_MESSAGE =
  '연결이 끊겨 답을 끝까지 받지 못했습니다. 답은 서버에서 계속 만들어 저장되니, 저장되면 여기에 불러옵니다 — 같은 질문을 다시 보내지 마세요.';
export const STREAM_CUT_GAVE_UP =
  '저장된 답을 찾지 못했습니다 — 답을 만들다 멈췄을 수 있습니다. 대화를 다시 열어 확인한 뒤 필요하면 다시 물어 주세요.';
/** 저장됐는지 다시 볼 간격 */
export const STREAM_CUT_POLL_MS = 10_000;
/** 몇 번까지 볼지 — 대화 함수 한도(300초)를 조금 넘게 */
export const STREAM_CUT_MAX_CHECKS = 33;

export type StreamCut = { conversationId: string; messageId: string };

/**
 * 읽기가 끝났을 때 끊긴 것인지 — `done`도 `error`도 받지 못했고, 서버가 대화·답 id(`meta`)를 알려 줬을 때만.
 * id를 모르면 서버가 무엇을 저장할지 알 수 없어 기다리지 않는다
 */
export function cutTarget(
  ended: { done: boolean; error: boolean },
  meta: { conversationId: string | null; messageId: string | null },
): StreamCut | null {
  if (ended.done || ended.error) return null;
  if (!meta.conversationId || !meta.messageId) return null;
  return { conversationId: meta.conversationId, messageId: meta.messageId };
}

/** 읽은 대화의 메시지에 그 답이 저장돼 있는지 */
export function hasSavedAnswer(messages: unknown, messageId: string): boolean {
  if (!Array.isArray(messages)) return false;
  return messages.some(
    (m) => !!m && typeof m === 'object' && (m as { id?: unknown }).id === messageId && (m as { role?: unknown }).role === 'assistant',
  );
}
