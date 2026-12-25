import { NextRequest, NextResponse } from 'next/server';
import { BAD_BODY_MESSAGE, readJsonObject } from '@/lib/request-body';
import { getServerAuthSession } from '@/lib/auth';
import { jsonError } from '@/lib/agent-route-helpers';
import { prepareTurn } from '@/lib/assistant/prepare';
import { streamTurn } from '@/lib/assistant/stream';
import { readStopRequest } from '@/lib/assistant/stop';
import { readChatInstructions } from '@/lib/chat-instructions';
import { logSystem } from '@/lib/logger';
import type { TurnEvent } from '@/lib/assistant/types';

/**
 * 대화 한 턴. 일은 실행기(src/lib/assistant/)가 한다.
 * 여기서는 인증 → 준비(거절이면 JSON) → SSE로 흘려보내기만 한다.
 */
/** 함수 시간 제한을 적어 둔다 — 앱 단계의 시간 예산(stream.ts `APP_STEP_TIME_BUDGET_MS`)이 이 값을 전제로 한다(연동·예약 라우트와 같은 300초) */
export const maxDuration = 300;

function sse(event: TurnEvent): string {
  return `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`;
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return jsonError('인증이 필요합니다.', 401);

    const body = await readJsonObject(request);
    if (!body) return jsonError(BAD_BODY_MESSAGE, 400);
    // 내 답변 지침(2026-12-01, 0140) — 대화 화면만. 못 읽으면 지침 없이 답한다(대화를 막지 않음 — 운영 기록에 남김)
    let personalInstructions = '';
    try {
      personalInstructions = await readChatInstructions(session.user.id);
    } catch (err) {
      await logSystem({ level: 'warning', category: 'database', message: '답변 지침을 읽지 못해 지침 없이 답했습니다', details: { code: (err as { code?: string })?.code ?? 'unknown' } });
    }
    // 긴 문서를 쓰기 전에 되묻기(2026-12-25)는 이 화면의 대화에만 켠다 — 기관 API·예약·연동은 되물을 사람이 없다
    const prepared = await prepareTurn(session, body, { clarifyFirst: true, ...(personalInstructions ? { personalInstructions } : {}) });
    if (!prepared.ok) {
      // 능력 preflight 거절(참고 문서를 불러오지 못함 등)은 화면이 버튼을 고르도록 error.code에 싣는다.
      // 다른 거절은 지금 모양({ message, details }) 그대로
      const code = prepared.details?.code;
      if (typeof code === 'string') {
        return NextResponse.json({ ok: false, error: { message: prepared.message, code } }, { status: prepared.status });
      }
      return jsonError(prepared.message, prepared.status, prepared.details);
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          // 연결이 끊기면 enqueue가 던진다. 삼켜야 저장·사용 기록까지 끝까지 간다.
          const send = (event: TurnEvent) => {
            try {
              controller.enqueue(encoder.encode(sse(event)));
            } catch {
              // 클라이언트가 떠났다
            }
          };
          // 답변 멈추기(2026-11-28) — 대화 화면만. 연결이 끊겨도 멈추지 않고(답은 끝까지 저장) 직원이 따로 보낸 멈춤 요청으로만 멈춘다
          await streamTurn(prepared.turn, send, { stopRequested: (conversationId) => readStopRequest(conversationId) });
        } catch (error) {
          console.error('[chat] stream error:', error);
          try {
            controller.enqueue(encoder.encode(sse({ event: 'error', data: { message: '응답 생성 중 오류가 발생했습니다.' } })));
          } catch {
            // 클라이언트가 떠났다
          }
        } finally {
          try {
            controller.close();
          } catch {
            // 이미 닫혔다
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        // Vercel/nginx 프록시가 스트림을 버퍼링하지 않도록
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    console.error('채팅 오류:', error);
    // 원문은 서버 기록에만(2026-11-17) — 직원 화면에 DB·내부 오류 글이 나가지 않게
    return jsonError('서버 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.', 500);
  }
}
