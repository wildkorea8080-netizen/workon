'use client';

import { useSession } from 'next-auth/react';
import { useBranding } from '@/lib/use-branding';
import { signOutEverywhere } from '@/lib/sso-logout-client';

/**
 * '규정 비서 전용' 기관(0144)의 직원이 로그인했을 때 — 이 기관은 그룹웨어 메뉴의 링크(/staff)로 쓴다.
 * 링크 주소(열쇠)는 관리자만 알므로 여기서 알려 줄 수 없다 — 그룹웨어 메뉴를 쓰라고 안내한다.
 */
export default function LinkOnlyPage() {
  const branding = useBranding();
  const { data: session } = useSession();
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">{branding.name}</h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          이 기관은 로그인 없이 <strong>그룹웨어 메뉴의 규정 비서 링크</strong>로 이용합니다.
          <br />
          그룹웨어에서 규정 비서 메뉴를 눌러 주세요. 링크를 찾지 못하면 기관 관리자에게 문의해 주세요.
        </p>
        <button
          type="button"
          onClick={() => void signOutEverywhere('/login', session?.user?.sso)}
          className="mt-6 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
        >
          로그아웃
        </button>
      </div>
    </main>
  );
}
