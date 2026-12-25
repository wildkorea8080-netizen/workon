import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { disableOtp, otpStatus } from '@/lib/otp-enroll';
import { requestIp } from '@/lib/sign-in-throttle';
import { logSecurityEvent } from '@/lib/security-log';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/** 내 2단계 인증(0148) — 켰는지와 켠 때만 */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 볼 수 없습니다.', 403);
  const status = await otpStatus(session.user.id);
  if (!status.ok) return fail(status.message, status.status);
  return NextResponse.json({ ok: true, data: { enabled: status.enabled, enabledAt: status.enabledAt } });
}

/** 끄기 — `{ password, code }` 둘 다 맞아야 한다 */
export async function DELETE(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const result = await disableOtp(session.user.id, { password: body.password, code: body.code }, requestIp(request.headers));
  if (!result.ok) return fail(result.message, result.status);
  await logSecurityEvent(session.user.departmentId ?? null, session.user.id, 'otp_disabled', {}, 'high');
  return NextResponse.json({ ok: true, data: { enabled: false } });
}
