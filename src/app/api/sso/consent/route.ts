import { NextRequest, NextResponse } from 'next/server';
import { NEXTAUTH_SECRET } from '@/lib/config';
import { clientIpFrom } from '@/lib/ip-access';
import { appBaseUrl } from '@/lib/org-sso';
import { finishConsent, OIDC_SESSION_MAX_AGE_S } from '@/lib/sso-link';
import { defaultLinkIo } from '@/lib/sso-link-io';
import { applySsoCookies, clearPendingCookie } from '@/lib/sso-cookies';
import { SSO_PENDING_COOKIE } from '@/lib/sso-link-spec';

export const dynamic = 'force-dynamic';

/**
 * 개인정보 제공 동의(0141) — 로그인 전이라 공개. 서명한 대기 쿠키(10분)가 자격이고, 동의하면 조건을 다시 확인해
 * 계정을 만들거나(자동 등록) 동의를 기록한 뒤 세션을 만든다. 동의하지 않으면 아무것도 저장하지 않는다. 폼(`accept=yes|no`)으로 받는다
 */
export async function POST(request: NextRequest) {
  const base = appBaseUrl() || request.nextUrl.origin;
  let accept = false;
  try {
    const form = await request.formData();
    accept = form.get('accept') === 'yes';
  } catch {
    accept = false;
  }
  const io = defaultLinkIo({ ip: clientIpFrom(request.headers, request.ip), userAgent: request.headers.get('user-agent') });
  const out = await finishConsent(request.cookies.get(SSO_PENDING_COOKIE)?.value, accept, io, NEXTAUTH_SECRET);
  // 폼 POST 뒤에는 GET으로 옮겨 가게 303
  const res = NextResponse.redirect(new URL(out.redirect, base), 303);
  res.headers.set('Cache-Control', 'no-store');
  clearPendingCookie(res);
  applySsoCookies(res, base, out, OIDC_SESSION_MAX_AGE_S);
  return res;
}
