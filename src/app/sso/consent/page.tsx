import type { CSSProperties } from 'react';
import { cookies } from 'next/headers';
import { NEXTAUTH_SECRET } from '@/lib/config';
import { consentView } from '@/lib/sso-link';
import { LINK_CONSENT, SSO_PENDING_COOKIE } from '@/lib/sso-link-spec';
import { themeColorForSlug } from '@/lib/org-theme';
import { themeStyle } from '@/lib/theme-color';

export const dynamic = 'force-dynamic';

/**
 * 그룹웨어·기관 계정 정보 제공 동의(0141) — 처음 들어올 때 한 번. 대기 쿠키(서명, 10분)에 담긴 이름·이메일·부서를 보이고
 * [동의하고 시작] / [동의하지 않음]을 폼으로 `/api/sso/consent`에 보낸다(스크립트 없이 돈다).
 */
export default async function SsoConsentPage() {
  const view = consentView(cookies().get(SSO_PENDING_COOKIE)?.value, NEXTAUTH_SECRET, Date.now());
  const theme = view ? themeStyle(await themeColorForSlug(view.slug)) : null;
  return (
    <main
      className={`min-h-screen flex items-center justify-center p-4 bg-gradient-to-br ${theme ? 'from-ws-accent-hover via-ws-accent to-ws-accent-text' : 'from-[#001a5c] via-[#003087] to-[#0066CC]'}`}
      style={(theme ?? undefined) as CSSProperties | undefined}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        {!view ? (
          <>
            <h1 className="text-lg font-bold text-gray-900">동의 시간이 지났습니다</h1>
            <p className="mt-2 text-sm text-gray-600">그룹웨어에서 WORKON 링크를 다시 눌러 주세요.</p>
            <a href="/login" className="mt-4 inline-block text-sm text-gray-500 underline">로그인 화면으로</a>
          </>
        ) : (
          <>
            <h1 className="text-lg font-bold text-gray-900">{LINK_CONSENT.title}</h1>
            <p className="mt-2 text-sm text-gray-600">
              {view.existing
                ? '그룹웨어 계정으로 WORKON에 들어오려면 아래 정보를 받는 데 동의가 필요합니다(처음 한 번).'
                : '처음 들어오셨습니다. 아래 정보로 WORKON 계정을 만들려면 동의가 필요합니다.'}
            </p>
            <dl className="mt-4 space-y-1 rounded-lg bg-gray-50 p-3 text-sm">
              <div className="flex gap-2"><dt className="w-14 shrink-0 text-gray-500">이름</dt><dd className="break-all text-gray-900">{view.name}</dd></div>
              <div className="flex gap-2"><dt className="w-14 shrink-0 text-gray-500">이메일</dt><dd className="break-all text-gray-900">{view.email}</dd></div>
              <div className="flex gap-2"><dt className="w-14 shrink-0 text-gray-500">부서</dt><dd className="break-all text-gray-900">{view.deptLabel ?? '(받지 않음)'}</dd></div>
            </dl>
            <ul className="mt-4 space-y-1 text-xs text-gray-600">
              <li>· 받는 항목: {LINK_CONSENT.items}</li>
              <li>· 쓰는 곳: {LINK_CONSENT.purpose}</li>
              <li>· 보관 기간: {LINK_CONSENT.retention}</li>
              <li>· {LINK_CONSENT.refuse}</li>
            </ul>
            <form method="post" action="/api/sso/consent" className="mt-5 flex gap-2">
              <button type="submit" name="accept" value="yes" className="flex-1 rounded-lg bg-ws-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-ws-accent-hover">
                동의하고 시작
              </button>
              <button type="submit" name="accept" value="no" className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                동의하지 않음
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
