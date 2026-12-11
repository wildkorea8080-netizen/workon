// src/lib/sso-cookies.ts
// 기관 SSO·그룹웨어 링크(0141)의 응답 쿠키 — 세션 쿠키와 대기(동의 기다림) 쿠키를 라우트 셋이 같게 심는다.
import type { NextResponse } from 'next/server';
import { sessionCookieName } from '@/lib/org-sso';
import { SSO_PENDING_COOKIE, SSO_PENDING_TTL_MS } from '@/lib/sso-link-spec';

export function applySsoCookies(res: NextResponse, base: string, out: { session?: string; maxAgeS?: number; pending?: string }, defaultMaxAgeS: number): void {
  const secure = base.startsWith('https://');
  if (out.session) {
    res.cookies.set({ name: sessionCookieName(base), value: out.session, httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: out.maxAgeS ?? defaultMaxAgeS });
  }
  if (out.pending) {
    res.cookies.set({ name: SSO_PENDING_COOKIE, value: out.pending, httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: Math.floor(SSO_PENDING_TTL_MS / 1000) });
  }
}

export function clearPendingCookie(res: NextResponse): void {
  res.cookies.set({ name: SSO_PENDING_COOKIE, value: '', maxAge: 0, path: '/' });
}
