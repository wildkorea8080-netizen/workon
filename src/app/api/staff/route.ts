import { NextResponse, type NextRequest } from 'next/server';
import { requestIp } from '@/lib/sign-in-throttle';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { askStaff, loadStaffConfig } from '@/lib/staff-ask/service';
import { staffAskDeps } from '@/lib/staff-ask/deps';
import { STAFF_ASK_MESSAGES } from '@/lib/staff-ask/spec';
import { NO_STORE, staffAccessOr, staffError, staffKeyOf } from '@/lib/staff-ask/http';
import { publicAskSse } from '@/lib/public-ask/sse';
import { logSystem } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * 직원 바로 묻기 링크(2026-12-15, 0143) — **로그인 없이 열린다**(그룹웨어 링크로 들어온 직원이 쓴다).
 * 자격은 머리글 `x-staff-key`의 열쇠(DB엔 SHA-256만) + 기관 접속 허용 IP(정해져 있을 때) + 기관 전체 관리자가 켠 설정.
 * 기관 하루 상한·기관 예산·개인정보 필터가 막고, 관리자가 고른 공식 비서의 문서만 근거로 쓴다. 질문·답 글은 서버에 남기지 않는다.
 * GET = 화면 설정(기관 이름·로고·테마 색·고른 비서), POST `{ agentId, question, previousQuestion? }` = SSE(`delta`·`done`·`error`)
 */
export async function GET(request: NextRequest) {
  const access = await staffAccessOr(request);
  if (access instanceof Response) return access;
  return NextResponse.json({ ok: true, data: loadStaffConfig(access) }, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return staffError(BAD_BODY_MESSAGE, 400);
  let result: Awaited<ReturnType<typeof askStaff>>;
  try {
    result = await askStaff({ key: staffKeyOf(request), ip: requestIp(request.headers), agentId: body.agentId, question: body.question, previousQuestion: body.previousQuestion }, staffAskDeps());
  } catch (err) {
    await logSystem({ level: 'warning', category: 'api', message: '직원 바로 묻기 질문을 처리하지 못했습니다', details: { code: (err as { code?: string })?.code ?? 'error' } });
    return staffError(STAFF_ASK_MESSAGES.unavailable, 503, 'unavailable');
  }
  if (!result.ok) return staffError(result.message, result.status, result.code);
  const stream = publicAskSse(result.events);
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'Referrer-Policy': 'no-referrer' } });
}
