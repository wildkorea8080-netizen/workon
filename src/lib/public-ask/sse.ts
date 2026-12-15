import { PUBLIC_ASK_MESSAGES } from '@/lib/public-ask/spec';

/**
 * 시민 상담 답 사건 → SSE 흐름(시민 창 `/api/ask/[slug]`·관리자 미리 물어보기가 함께 쓴다).
 *
 * 받는 쪽이 끊어도(시민이 창을 닫음) **사건을 끝까지 읽는다**(2026-12-15). 예전에는 끊긴 뒤 `enqueue`가 던져 for-await가 빠져나갔고,
 * 그러면 답 생성기가 그 자리에서 닫혀 그 뒤의 사용 기록(`public_ask` — 기관 예산·월 토큰)과 상담 기록 마무리를 건너뛰었다 —
 * 업체에 이미 쓴 토큰이 기관 예산에서 빠지고 기록이 끝나지 않은 채 남았다. 직원 대화(`/api/chat`)와 같은 규칙.
 */
export function publicAskSse(events: AsyncIterable<unknown>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let closed = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (ev: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
        } catch {
          closed = true; // 받는 쪽이 떠났다 — 읽기는 계속한다
        }
      };
      try {
        for await (const ev of events) send(ev);
      } catch {
        send({ type: 'error', message: PUBLIC_ASK_MESSAGES.unavailable });
      }
      if (!closed) {
        closed = true;
        try {
          controller.close();
        } catch {
          // 이미 닫혔다
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
}
