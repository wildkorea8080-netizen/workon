import { NextRequest, NextResponse } from 'next/server';
import { NEXTAUTH_SECRET } from '@/lib/config';
import { clientIpFrom } from '@/lib/ip-access';
import { appBaseUrl, defaultSsoIo, finishSso, SSO_SESSION_MAX_AGE_S, SSO_STATE_COOKIE } from '@/lib/org-sso';
import { defaultLinkIo } from '@/lib/sso-link-io';
import { applySsoCookies } from '@/lib/sso-cookies';

export const dynamic = 'force-dynamic';

/**
 * 기관 SSO 돌아옴(0107) — 계정 서비스가 보낸 code·state를 확인해 id_token을 검증하고, 이 기관에 등록된 직원이면 세션 쿠키를 만든다.
 * 상태 쿠키는 한 번 쓰면 지운다. 실패는 로그인 화면으로 까닭(`?error=sso_…`)과 함께.
 * (0141) 등록되지 않은 직원이고 자동 등록이 켜져 있으면 대기 쿠키와 함께 동의 화면으로
 */
export async function GET(request: NextRequest) {
  const base = appBaseUrl() || request.nextUrl.origin;
  const meta = { ip: clientIpFrom(request.headers, request.ip), userAgent: request.headers.get('user-agent') };
  const out = await finishSso(request.nextUrl.searchParams, request.cookies.get(SSO_STATE_COOKIE)?.value, defaultSsoIo(meta), base, NEXTAUTH_SECRET, defaultLinkIo(meta));
  const res = NextResponse.redirect(new URL(out.redirect, base), 302);
  res.headers.set('Cache-Control', 'no-store');
  res.cookies.set({ name: SSO_STATE_COOKIE, value: '', maxAge: 0, path: '/api/sso' });
  applySsoCookies(res, base, out, SSO_SESSION_MAX_AGE_S);
  return res;
}
