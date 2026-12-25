import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { enableOtp } from '@/lib/otp-enroll';
import { logSecurityEvent } from '@/lib/security-log';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/** 2단계 인증 켜기(0148) — `{ code }`: 등록한 인증 앱의 지금 숫자를 한 번 맞혀야 켠다 */
export async function POST(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const result = await enableOtp(session.user.id, body.code);
  if (!result.ok) return fail(result.message, result.status);
  await logSecurityEvent(session.user.departmentId ?? null, session.user.id, 'otp_enabled', {}, 'medium');
  return NextResponse.json({ ok: true, data: { enabled: true, enabledAt: result.enabledAt } });
}
