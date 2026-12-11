import { NextRequest, NextResponse } from 'next/server';
import { NEXTAUTH_SECRET } from '@/lib/config';
import { clientIpFrom } from '@/lib/ip-access';
import { appBaseUrl } from '@/lib/org-sso';
import { finishLinkLogin } from '@/lib/sso-link';
import { defaultLinkIo } from '@/lib/sso-link-io';
import { applySsoCookies } from '@/lib/sso-cookies';
import { LINK_SESSION_MAX_AGE_S } from '@/lib/sso-link-spec';

export const dynamic = 'force-dynamic';

/**
 * 그룹웨어 링크 로그인(0141) — 로그인 전이라 공개. 그룹웨어가 기관 키로 암호화한 토큰(`t`)이 자격이다(3분·한 번만).
 * 동의한 직원이면 12시간 세션을 만들어 '/'로, 처음이거나 동의 전이면 대기 쿠키와 함께 동의 화면으로, 아니면 로그인 화면으로 까닭과 함께.
 * 토큰은 기록하지 않는다
 */
export async function GET(request: NextRequest, { params }: { params: { slug: string } }) {
  const base = appBaseUrl() || request.nextUrl.origin;
  const io = defaultLinkIo({ ip: clientIpFrom(request.headers, request.ip), userAgent: request.headers.get('user-agent') });
  const out = await finishLinkLogin(params.slug, request.nextUrl.searchParams.get('t'), io, NEXTAUTH_SECRET);
  const res = NextResponse.redirect(new URL(out.redirect, base), 302);
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  applySsoCookies(res, base, out, LINK_SESSION_MAX_AGE_S);
  return res;
}
