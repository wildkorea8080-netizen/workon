import { NextRequest, NextResponse } from 'next/server';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { requestIp } from '@/lib/sign-in-throttle';
import { getServerAuthSession } from '@/lib/auth';
import { startOtpSetup } from '@/lib/otp-enroll';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/**
 * 2단계 인증 등록 시작(0148) — `{ password }`(지금 비밀번호)를 확인한 뒤 새 키를 만들어 암호화해 두고, 키·인증 앱 주소·QR을 **이 응답에서 한 번만** 돌려준다.
 * 아직 켜지 않는다(`/api/my/otp/enable`에서 숫자를 맞혀야 켠다). 다시 부르면 앞 키는 버린다
 */
export async function POST(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  try {
    const result = await startOtpSetup(session.user.id, session.user.email ?? 'WORKON', body.password, requestIp(request.headers));
    if (!result.ok) return fail(result.message, result.status);
    return NextResponse.json({ ok: true, data: { secret: result.secret, uri: result.uri, qr: result.qr } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[my/otp/setup]', (err as { code?: string })?.code ?? 'error');
    return fail('등록을 시작하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 500);
  }
}
