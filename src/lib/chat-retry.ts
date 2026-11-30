// src/lib/chat-retry.ts
// 실패한 답 다시 보내기(2026-11-30) — AI 서비스가 붐비거나(429·529) 잠깐 끊겨 답이 실패하면 말풍선에 '잠시 뒤 다시'만 뜨고,
// 입력창은 보낼 때 이미 비워져 직원이 같은 질문을 다시 적어야 했다(대화 턴은 실패하면 질문도 저장하지 않는다). 다시 보낼 수
// 있는 실패면 보낸 요청을 쥐고 말풍선 아래 '다시 보내기'로 똑같이 다시 보낸다. 화면 공용 잎 파일 — 아무것도 import하지 않는다

export type TurnFailure =
  /** 스트림이 시작되기 전에 서버가 JSON으로 거절했다 */
  | { phase: 'rejected'; status: number }
  /** 스트림 도중 오류 이벤트 */
  | { phase: 'stream_error' }
  /** 응답을 받지 못했다(연결 실패) — 서버가 대화·답 id를 알리기 전 */
  | { phase: 'network' };

/**
 * 다시 보내도 될 실패인가. 입력형 앱은 이어 실행 길이 따로라 빼고, 거절은 서버 쪽이 잠깐 안 된 것(5xx)만 —
 * 4xx(입력·권한·한도)는 같은 요청을 다시 보내도 같다. 첨부를 붙인 요청이 스트림 전에 거절되면 칩이 입력창으로 돌아가므로 빼고
 * (다시 보내면 같은 파일이 두 길로 나간다), 그 길로 다시 보낸다
 */
export function canRetryTurn(failure: TurnFailure, { isApp, hasAttachments }: { isApp: boolean; hasAttachments: boolean }): boolean {
  if (isApp) return false;
  if (failure.phase === 'rejected') return failure.status >= 500 && !hasAttachments;
  return true;
}

/**
 * 다시 보낼 요청. 스트림이 시작됐으면 서버가 대화를 만들고 첨부를 그 대화에 묶었다 — 그 대화로, 첨부는 다시 묶지 않고
 * (대화에 그대로 있다) 보낸다. 시작 전이면 보낸 그대로
 */
export function retryRequest<R extends { conversationId: string | null; attachmentIds: string[] }>(req: R, startedConversation: string | null): R {
  if (!startedConversation) return req;
  return { ...req, conversationId: startedConversation, attachmentIds: [] };
}

export const RETRY_TURN_LABEL = '↻ 다시 보내기';
