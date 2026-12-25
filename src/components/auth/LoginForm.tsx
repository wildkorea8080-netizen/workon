'use client';

import { useState, type CSSProperties } from 'react';
import { signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { DEFAULT_BRANDING, useBranding } from '@/lib/use-branding';
import { themeStyle } from '@/lib/theme-color';
import { ACCOUNT_DORMANT, ACCOUNT_LOCKED, DORMANT_MESSAGE, IP_LOCKED, IP_LOCKED_MESSAGE, LOCKED_MESSAGE } from '@/lib/sign-in-lock-spec';
import { AUTH_UNAVAILABLE, AUTH_UNAVAILABLE_MESSAGE } from '@/lib/auth-unavailable';
import { OTP_BUSY, OTP_BUSY_MESSAGE, OTP_INVALID, OTP_INVALID_MESSAGE, OTP_REQUIRED, OTP_REQUIRED_MESSAGE } from '@/lib/otp-spec';
import { SSO_ONLY, SSO_ONLY_MESSAGE, ssoErrorMessage } from '@/lib/org-sso-spec';

/**
 * 로그인 폼.
 *
 * /login 과 /signin/{slug} 가 함께 쓴다. 화면을 복제하면 한쪽만 고치는
 * 사고가 나므로 한 벌만 둔다. slug가 있으면 그 기관 브랜딩으로 그린다.
 */
export default function LoginForm({ slug, themeColor, ssoLabel, ssoOnly = false }: { slug?: string; themeColor?: string | null; ssoLabel?: string | null; ssoOnly?: boolean }) {
  const searchParams = useSearchParams();
  // 기관 전용 경로(/signin/{slug})면 그 기관 브랜딩으로 그린다. 공용 /login은 언제나 기본 브랜딩(2026-12-17) —
  // 예전엔 이 브라우저에 남은 로그인의 기관 로고가 나와, 로그아웃하지 않은 PC에서 다른 기관 사람이 협회 로고를 보았다
  const orgBranding = useBranding(slug);
  const branding = slug ? orgBranding : DEFAULT_BRANDING;
  const redirectError = searchParams.get('error');
  const role = searchParams.get('role');
  const signupSuccess = searchParams.get('message') === 'signup-success';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  // 2단계 인증(0148) — 서버가 숫자가 필요하다고 답한 뒤에만 칸을 보인다(켜지 않은 계정은 보지 않는다)
  const [otpNeeded, setOtpNeeded] = useState(false);
  const [otp, setOtp] = useState('');

  const isAdminLogin = role === 'admin';
  // 기관 전용 로그인(/signin/{slug})은 그 기관 테마 색(0067)으로 — 정하지 않은 기관과 공용 /login은 지금 남색 그대로
  // 서버가 읽어 준 색(첫 그림부터)이 있으면 그것을, 없으면 브랜딩 응답의 색
  const theme = slug ? themeStyle(themeColor !== undefined ? themeColor : branding.themeColor) : null;
  const c = theme
    ? { bg: 'from-ws-accent-hover via-ws-accent to-ws-accent-text', sub: 'text-white/80', field: 'focus:ring-ws-accent/30 focus:border-ws-accent', button: 'bg-ws-accent hover:bg-ws-accent-hover', link: 'hover:text-ws-accent-text', strong: 'text-ws-accent-text' }
    : { bg: 'from-[#001a5c] via-[#003087] to-[#0066CC]', sub: 'text-white/60', field: 'focus:ring-[#003087]/30 focus:border-[#003087]', button: 'bg-[#003087] hover:bg-[#002070]', link: 'hover:text-[#003087]', strong: 'text-[#003087]' };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    const res = await signIn('credentials', { redirect: false, email, password, ...(otpNeeded ? { otp } : {}) });
    setLoading(false);
    if (res?.error === OTP_REQUIRED) {
      // 비밀번호는 맞았다 — 숫자 칸을 보이고 다시 보내게 한다(실패가 아니다)
      setOtpNeeded(true);
      setOtp('');
      return;
    }
    if (res?.error === OTP_INVALID || res?.error === OTP_BUSY) {
      setOtpNeeded(true);
      setOtp('');
      setMessage(res.error === OTP_BUSY ? OTP_BUSY_MESSAGE : OTP_INVALID_MESSAGE);
      return;
    }
    if (res?.error) {
      // 비밀번호부터 다시 — 숫자 칸을 거둔다
      setOtpNeeded(false);
      setOtp('');
      // 로그인 실패 잠금(2026-11-13) — 서버가 ACCOUNT_LOCKED를 던지면 잠김 안내
      // IP 잠금(2026-11-17)은 계정 잠금과 안내가 다르다 — 기관 관리자가 아니라 서비스 운영자가 푼다
      setMessage(res.error === ACCOUNT_LOCKED ? LOCKED_MESSAGE : res.error === IP_LOCKED ? IP_LOCKED_MESSAGE : res.error === ACCOUNT_DORMANT ? DORMANT_MESSAGE : res.error === AUTH_UNAVAILABLE ? AUTH_UNAVAILABLE_MESSAGE : res.error === SSO_ONLY ? SSO_ONLY_MESSAGE : '이메일 또는 비밀번호가 올바르지 않습니다.');
      return;
    }
    // 화면을 새로 받아 연다(2026-12-17) — router.push는 이 탭에 남은 로그인 전 화면 사본('/'는 정적이라 5분)을 그대로 써
    // 미들웨어를 거치지 않을 수 있다: 규정 비서 전용 기관 관리자가 '관리자 포털' 대신 옛 직원 화면을 먼저 보았다
    window.location.assign(isAdminLogin ? '/admin' : '/');
  }

  const errorMsg =
    redirectError === 'unauthorized' ? '관리자 권한이 필요합니다.' :
    redirectError === 'unauthenticated' ? '다시 로그인해주세요.' :
    redirectError === 'session_changed' ? '권한이나 소속이 바뀌어 로그아웃되었습니다. 다시 로그인해 주세요.' :
    redirectError === 'session_ended' ? '로그인이 끝났습니다. 다시 로그인해 주세요.' :
    redirectError === 'password_changed' ? '비밀번호가 바뀌어 로그아웃되었습니다. 새 비밀번호로 다시 로그인해 주세요.' :
    // 기관 SSO(0107)에서 돌아온 까닭
    ssoErrorMessage(redirectError);

  return (
    <main className={`min-h-screen bg-gradient-to-br ${c.bg} flex items-center justify-center px-4`} style={(theme ?? undefined) as CSSProperties | undefined}>
      <div className="w-full max-w-[420px]">

        {/* 로고 영역 */}
        <div className="text-center mb-8">
          {branding.logoUrl ? (
            // 44x44 정사각형 상자에 넣으면 가로형 CI가 44x13으로 눌려 사실상
            // 안 보인다. 기관 전용 로그인 화면은 직원이 "우리 기관 시스템"임을
            // 확인하는 자리라 CI가 읽혀야 한다. 흰 판을 까는 이유는 헤더와 같다.
            <div className="inline-flex items-center justify-center bg-white rounded-2xl px-6 py-4 mb-4 shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoUrl}
                alt={branding.name}
                className="h-14 max-w-[240px] object-contain"
              />
            </div>
          ) : (
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/15 backdrop-blur mb-4 shadow-lg">
              <span className="text-3xl">🏛️</span>
            </div>
          )}
          {/* CI에 기관명이 이미 들어 있으면 같은 말을 두 번 하게 된다.
              다만 제목 자체는 남겨 화면 낭독기와 검색이 읽을 수 있게 한다. */}
          <h1
            className={
              branding.logoUrl
                ? 'sr-only'
                : 'text-2xl font-bold text-white tracking-tight'
            }
          >
            {branding.name}
          </h1>
          <p className={`${c.sub} text-sm mt-1`}>
            {slug ? '기관 전용 로그인' : '공공기관 전용 AI 비서 플랫폼'}
          </p>
        </div>

        {/* 카드 */}
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-900">
              {isAdminLogin ? '관리자 로그인' : '로그인'}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {isAdminLogin ? '관리자 계정으로 로그인합니다.' : '계정 정보를 입력해주세요.'}
            </p>
          </div>

          {/* 알림 */}
          {errorMsg && (
            <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {errorMsg}
            </div>
          )}
          {signupSuccess && (
            <div className="mb-4 px-4 py-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700 flex items-center gap-2">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              회원가입이 완료되었습니다!
            </div>
          )}
          {message && (
            <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              {message}
            </div>
          )}

          {/* 기관 SSO 전용(0109) — 직원은 기관 계정 단추로. 비밀번호 칸은 기관 관리자용으로 아래에 남긴다 */}
          {slug && ssoLabel && ssoOnly && (
            <div className="mb-5">
              <a href={`/api/sso/${encodeURIComponent(slug)}/start`} className={`block w-full rounded-xl py-3 text-center text-sm font-semibold text-white ${c.button} transition-colors shadow-sm`}>
                {ssoLabel}
              </a>
              <p className="mt-2 text-xs leading-5 text-slate-500">이 기관의 직원은 기관 계정으로 로그인합니다. 아래 이메일·비밀번호 로그인은 기관 관리자만 됩니다.</p>
              <div className="mt-4 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />관리자 로그인<span className="h-px flex-1 bg-slate-200" /></div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">이메일</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                placeholder="example@gov.kr"
                className={`w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${c.field} transition-all`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">비밀번호</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className={`w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${c.field} transition-all`}
              />
            </div>

            {otpNeeded && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">인증 숫자</label>
                <input
                  value={otp}
                  onChange={e => setOtp(e.target.value)}
                  required
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  placeholder="6자리 숫자"
                  className={`w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${c.field} transition-all`}
                />
                <p className="mt-1.5 text-xs text-slate-500">{OTP_REQUIRED_MESSAGE}</p>
              </div>
            )}

            <div className="-mt-1 text-right">
              <Link href="/forgot-password" className={`text-xs text-slate-500 ${c.link} transition-colors`}>비밀번호를 잊으셨나요?</Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 ${c.button} disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-sm transition-colors shadow-sm mt-2`}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  로그인 중...
                </span>
              ) : '로그인'}
            </button>
          </form>

          {/* 기관 SSO(0107) — 이 기관이 켰을 때만. 계정 서비스로 갔다가 이 기관에 등록된 직원이면 들어온다 */}
          {slug && ssoLabel && !ssoOnly && (
            <div className="mt-4">
              <div className="mb-3 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />또는<span className="h-px flex-1 bg-slate-200" /></div>
              <a href={`/api/sso/${encodeURIComponent(slug)}/start`} className="block w-full rounded-xl border border-slate-300 py-3 text-center text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50">
                {ssoLabel}
              </a>
            </div>
          )}

          {/* 하단 링크 */}
          <div className="mt-5 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <Link
              href={isAdminLogin ? '/login' : '/login?role=admin'}
              className={`${c.link} transition-colors`}
            >
              {isAdminLogin ? '일반 사용자 로그인' : '관리자 로그인'}
            </Link>
            {!isAdminLogin && (
              <Link href="/signup" className={`${c.link} transition-colors`}>
                계정이 없으신가요? <span className={`font-semibold ${c.strong}`}>회원가입</span>
              </Link>
            )}
          </div>
        </div>

        {/* 하단 문구 */}
        <p className="text-center text-white/40 text-xs mt-6">
          © 2026 WORKON. 공공기관 전용 서비스
        </p>
      </div>
    </main>
  );
}
