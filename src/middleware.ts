import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { clientIpFrom, isIpAllowed } from '@/lib/ip-access';
import { superJwtSecret } from '@/lib/super-secret';
import { BAD_ROUTE_ID_MESSAGE, badRouteId } from '@/lib/api-route-ids';
import {
  allowedWhileMustChange, deptSsoOnly, readDeptRegulationOnly, readDeptSsoOnly, readIpPolicy, readMaintenance, readPublicAskOrigins, readSuperAdminState, readSuperAdminStatus, readUserStatus, restConfig, sessionCookieNames, superAdminActive, superAllowedWhileMustChange, superMustChange, superTokenIat, superTokenSub, userSessionVerdict,
  type SessionVerdict,
} from '@/lib/middleware-db';
import { frameAncestors } from '@/lib/public-ask/spec';
import { regulationOnlyTarget } from '@/lib/regulation-only';
import { timedFetch, MIDDLEWARE_DB_TIMEOUT_MS } from '@/lib/timed-fetch';

/** 미들웨어의 DB 읽기 — 5초를 넘으면 읽기 실패로(기존 규칙대로 마지막 값·열림/닫힘), 모든 화면 요청을 붙잡지 않게(2026-12-15) */
const dbFetch = timedFetch(MIDDLEWARE_DB_TIMEOUT_MS);

const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET ?? '';

const PUBLIC_FILE = /\.(.*)$/;
const SUPER_COOKIE = 'super_token';

// 점검 모드 캐시 (Edge Runtime 모듈 레벨, 30초 TTL)
let maintenanceCache: { value: boolean; message: string; ts: number } | null = null;
const CACHE_TTL = 30_000;

async function checkMaintenance(): Promise<{ on: boolean; message: string }> {
  if (maintenanceCache && Date.now() - maintenanceCache.ts < CACHE_TTL) {
    return { on: maintenanceCache.value, message: maintenanceCache.message };
  }
  // 서비스 키로 읽는다(2026-11-13, `middleware-db.ts`) — 공개 키로는 RLS 때문에 언제나 0행이라 점검 모드가 걸린 적이 없었다
  const read = await readMaintenance(restConfig(), dbFetch);
  if (read.ok) maintenanceCache = { value: read.on, message: read.message, ts: Date.now() };
  return { on: read.on, message: read.message };
}

// ── 접속 IP 제한 (0023) ─────────────────────────────────────
//
// 판정 자체는 src/lib/ip-access.ts의 순수 함수가 한다. 여기서는 "이 사용자의
// 기관이 어떤 대역을 허용하는가"만 가져온다.
//
// 미들웨어는 요청마다 돈다. 그래서 **제한을 켠 기관이 하나라도 있는지**를
// 먼저 보고, 없으면 거기서 끝낸다 — 이 기능을 쓰지 않는 배포에서는 30초에
// 한 번 작은 조회 하나가 전부다.
let ipCache: { byDept: Map<string, string[]>; ts: number } | null = null;

async function allowedIpsForDepartment(departmentId: string | null): Promise<string[]> {
  if (!departmentId) return [];

  if (!ipCache || Date.now() - ipCache.ts >= CACHE_TTL) {
    ipCache = { byDept: await loadIpPolicy(), ts: Date.now() };
  }
  return ipCache.byDept.get(departmentId) ?? [];
}

// 서비스 키로 읽는다(2026-11-13, `middleware-db.ts`) — 공개 키로는 RLS 때문에 기관이 0행이라 접속 허용 IP가 걸린 적이 없었다.
// 조회 실패는 "제한 없음"으로 떨어진다(IP 제한은 인증 위에 얹는 두 번째 층 — 부서 범위·커넥터 범위는 반대로 닫는다).
async function loadIpPolicy(): Promise<Map<string, string[]>> {
  return readIpPolicy(restConfig(), dbFetch);
}

// 슈퍼관리자 계정이 지금도 활성인가(2026-11-13) — 토큰은 24시간이라 비활성화해도 만료까지 쓰이던 공백을 닫는다
const superStatusCache = new Map<string, { active: boolean; at: number }>();

// 직원 세션 계정 상태 기억(2026-11-16) — 30초
const userStatusCache: Parameters<typeof userSessionVerdict>[0] = new Map();
// 부서의 기관이 SSO 전용(0109)인가 — 30초
const ssoOnlyCache = new Map<string, { on: boolean; at: number }>();
/** 기관 '규정 비서 전용'(0144) — 부서마다 30초 */
const regulationOnlyCache = new Map<string, { on: boolean; at: number }>();
// 시민 상담 창(0136)을 넣을 수 있는 홈페이지 — 기관(slug)마다 60초 기억, 못 읽으면 자기 주소만(닫힘)
const publicAskFrameCache = new Map<string, { value: string; at: number }>();
async function publicAskFrame(slug: string): Promise<string> {
  const hit = publicAskFrameCache.get(slug);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  const origins = await readPublicAskOrigins(restConfig(), slug, dbFetch);
  const value = origins === 'error' ? frameAncestors([]) : frameAncestors(origins);
  if (origins !== 'error') publicAskFrameCache.set(slug, { value, at: Date.now() });
  return value;
}

/** 로그인 화면들 — 끝난 세션이면 쿠키만 지우고 그대로 보인다(로그인 화면으로 다시 보내면 돌기만 한다) */
const SIGN_IN_PAGES = /^\/(login|signin|signup|register|forgot-password|reset-password|sso)(\/|$)/;

/** 끝난 직원 세션 — 쿠키를 지우고 API는 401, 화면은 로그인으로 */
function endUserSession(req: NextRequest, pathname: string, verdict: SessionVerdict | 'impersonation'): NextResponse {
  const res = pathname.startsWith('/api')
    ? NextResponse.json({ ok: false, error: { message: verdict === 'changed' ? '권한이나 소속이 바뀌었습니다. 다시 로그인해 주세요.' : verdict === 'password_changed' ? '비밀번호가 바뀌었습니다. 새 비밀번호로 다시 로그인해 주세요.' : verdict === 'sso_only' ? '이 기관은 직원 로그인을 기관 계정(SSO)으로만 받습니다. 기관 계정으로 다시 로그인해 주세요.' : verdict === 'sso_logged_out' ? '기관 계정에서 로그아웃되어 로그인이 끝났습니다. 다시 로그인해 주세요.' : '로그인이 끝났습니다. 다시 로그인해 주세요.' } }, { status: 401 })
    : SIGN_IN_PAGES.test(pathname)
      ? NextResponse.next()
      : (() => {
          const url = req.nextUrl.clone();
          url.pathname = '/login';
          url.search = '';
          url.searchParams.set('error', verdict === 'changed' ? 'session_changed' : verdict === 'password_changed' ? 'password_changed' : verdict === 'sso_only' ? 'sso_only' : verdict === 'sso_logged_out' ? 'sso_logged_out' : 'session_ended');
          return NextResponse.redirect(url);
        })();
  for (const name of sessionCookieNames(req.cookies.getAll().map((c) => c.name))) {
    res.cookies.set({ name, value: '', maxAge: 0, path: '/' });
  }
  return res;
}
async function superTokenActive(token: string): Promise<boolean> {
  if (!(await verifySuperTokenEdge(token))) return false;
  // 비밀번호를 바꾼 때보다 앞서 받은 토큰은 끝(2026-11-17 — 다른 기기의 슈퍼관리자 로그인도)
  return superAdminActive(superStatusCache, superTokenSub(token), (sub) => readSuperAdminState(restConfig(), sub, dbFetch), Date.now(), superTokenIat(token));
}

/**
 * Edge Runtime 호환 JWT 서명 검증 (Web Crypto API)
 */
// 운영에서 SUPER_JWT_SECRET이 비면 거절한다(2026-11-13 — 예전에는 소스에 적힌 고정 값으로 검증해 누구나 토큰을 만들 수 있었다)
async function verifySuperTokenEdge(token: string): Promise<boolean> {
  try {
    const secret = superJwtSecret();
    if (!secret) return false;

    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [header, payload, sig] = parts;

    // 서명 검증
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = Uint8Array.from(
      atob(sig.replace(/-/g, '+').replace(/_/g, '/')),
      c => c.charCodeAt(0)
    );
    const data = new TextEncoder().encode(`${header}.${payload}`);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, data);
    if (!valid) return false;

    // 만료 검증
    const decoded = JSON.parse(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    );
    return decoded.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 주소의 id 자리가 uuid 꼴이 아니면 라우트까지 보내지 않는다(2026-11-23) — DB가 'uuid 꼴이 아님'(22P02)으로
  // 거절해 라우트가 503 '잠시 뒤 다시'(읽기 실패)로 답하던 것. 없는 주소는 404다(src/lib/api-route-ids.ts)
  if (badRouteId(pathname)) {
    return NextResponse.json({ ok: false, error: { message: BAD_ROUTE_ID_MESSAGE } }, { status: 404 });
  }

  // ── 점검 모드 체크 (/super, /maintenance, /api/super, /api/system은 제외) ──
  const isExempt =
    pathname.startsWith('/super') ||
    pathname.startsWith('/maintenance') ||
    pathname.startsWith('/api/super') ||
    pathname.startsWith('/api/system') ||
    // 계정 서비스가 보내는 back-channel 로그아웃(0114) — 점검 중에도 받아 둬야 점검 뒤에 끝났어야 할 로그인이 남지 않는다
    pathname === '/api/sso/backchannel-logout' ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/auth') ||
    PUBLIC_FILE.test(pathname);

  if (!isExempt) {
    const { on: isMaintenance } = await checkMaintenance();
    if (isMaintenance) {
      // 슈퍼관리자 토큰 있으면 통과
      const superToken = req.cookies.get(SUPER_COOKIE)?.value;
      const isSuperAdmin = superToken ? await superTokenActive(superToken) : false;
      if (!isSuperAdmin) {
        // API에 리디렉션을 주면 fetch가 점검 안내 HTML을 받아 "알 수 없는
        // 오류"가 된다. matcher에 /api를 넣으면서 이 경로가 처음으로
        // 점검 모드에 걸리게 됐으므로 함께 처리한다.
        if (pathname.startsWith('/api')) {
          return NextResponse.json(
            { ok: false, error: { message: '서비스 점검 중입니다. 잠시 후 다시 시도해주세요.' } },
            { status: 503 }
          );
        }
        return NextResponse.redirect(new URL('/maintenance', req.url));
      }
    }
  }

  // 정적 파일, Next.js 내부 경로 통과
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/super/auth') ||
    pathname.startsWith('/static') ||
    PUBLIC_FILE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // ── 슈퍼관리자 API(2026-11-13) — 서명이 맞는 토큰이어도 비활성화·삭제된 슈퍼관리자면 막는다.
  // 라우트의 getSuperAdminFromRequest는 서명만 보므로(DB를 안 봄) 여기서 계정 상태를 한 번 더 본다.
  // 토큰이 없거나 서명이 틀리면 라우트가 401로 막으니 그대로 넘긴다.
  if (pathname.startsWith('/api/super')) {
    const superToken = req.cookies.get(SUPER_COOKIE)?.value;
    if (superToken && (await verifySuperTokenEdge(superToken)) && !(await superTokenActive(superToken))) {
      const res = NextResponse.json({ ok: false, error: '인증 필요' }, { status: 401 });
      res.cookies.set({ name: SUPER_COOKIE, value: '', maxAge: 0, path: '/' });
      return res;
    }
    // 임시 비밀번호인 슈퍼관리자는 비밀번호 바꾸기만(2026-11-17)
    if (superToken && superMustChange(superStatusCache, superTokenSub(superToken)) && !superAllowedWhileMustChange(pathname)) {
      return NextResponse.json({ ok: false, error: '비밀번호를 먼저 바꿔 주세요.', code: 'password_change_required' }, { status: 403 });
    }
    return NextResponse.next();
  }

  // ── 시민 상담 창(0136) — 시민이 로그인 없이 쓴다. 로그인·기관 접속 허용 IP·세션 검사를 하지 않고(점검 모드는 위에서 이미 걸림),
  // 화면은 그 기관이 허용한 홈페이지에서만 넣을 수 있게 frame-ancestors를 건다(vercel.json의 X-Frame-Options DENY는 /ask 밖에만)
  if (pathname === '/api/ask' || pathname.startsWith('/api/ask/')) return NextResponse.next();
  // ── 직원 바로 묻기 링크(0143) — 그룹웨어 링크로 들어온 직원이 로그인 없이 쓴다. 자격(열쇠·기관 접속 허용 IP)은 라우트가 본다.
  // 열쇠는 주소 조각(#k=)에 있어 서버로 오지 않고, 화면이 머리글로 보낸다 — 화면 응답은 Referer를 싣지 않게
  if (pathname === '/api/staff' || pathname.startsWith('/api/staff/')) return NextResponse.next();
  if (pathname === '/staff' || pathname === '/staff/') {
    const res = NextResponse.next();
    res.headers.set('Referrer-Policy', 'no-referrer');
    return res;
  }
  const askPage = /^\/ask\/([^/]+)\/?$/.exec(pathname);
  if (askPage) {
    const res = NextResponse.next();
    res.headers.set('Content-Security-Policy', await publicAskFrame(askPage[1].toLowerCase()));
    return res;
  }

  // ── 접속 IP 제한 (0023) ───────────────────────────────────
  //
  // 슈퍼관리자 경로는 제외한다. 관리자가 대역을 잘못 적어 기관 전체가
  // 잠겼을 때 **되돌릴 통로가 하나는 남아야** 하기 때문이다. 슈퍼관리자는
  // 별도 인증(super_token)을 쓰고 기관에 속하지 않는다.
  //
  // 인증되지 않은 요청도 제외한다. 소속 기관을 알 수 없어 판정할 근거가
  // 없고, 어차피 그다음 인증 검사에서 막힌다.
  if (!pathname.startsWith('/super') && !pathname.startsWith('/blocked')) {
    const ipToken = await getToken({ req, secret: NEXTAUTH_SECRET });

    // ── 직원 세션 계정 상태(2026-11-16) — 비활성·탈퇴·권한/소속이 바뀐 계정의 옛 토큰을 끝낸다.
    // 대리 접근 토큰은 들어온 슈퍼관리자도 아직 활성인지 본다(비활성화한 슈퍼관리자의 대리 접근 2시간을 끊는다).
    if (ipToken?.sub) {
      const verdict = await userSessionVerdict(userStatusCache, ipToken, (sub) => readUserStatus(restConfig(), sub, dbFetch), Date.now(),
        (departmentId) => deptSsoOnly(ssoOnlyCache, departmentId, (id) => readDeptSsoOnly(restConfig(), id, dbFetch)));
      // 임시 비밀번호(0093) — 로그인은 살려 두고 '비밀번호 바꾸기'로만 보낸다
      if (verdict === 'must_change_password') {
        if (!allowedWhileMustChange(pathname)) {
          if (pathname.startsWith('/api')) {
            return NextResponse.json(
              { ok: false, error: { message: '임시 비밀번호로 로그인했습니다. 먼저 비밀번호를 바꿔 주세요.', code: 'password_change_required' } },
              { status: 403 }
            );
          }
          const url = req.nextUrl.clone();
          url.pathname = '/my/password';
          url.search = '';
          url.searchParams.set('required', '1');
          return NextResponse.redirect(url);
        }
      } else if (verdict !== 'ok') return endUserSession(req, pathname, verdict);
      if (ipToken.isImpersonating) {
        const by = ipToken.impersonatedBy;
        const superOk = await superAdminActive(superStatusCache, by, (sub) => readSuperAdminStatus(restConfig(), sub, dbFetch));
        if (!superOk) return endUserSession(req, pathname, 'impersonation');
      }
    }

    const ipDeptId = (ipToken?.departmentId as string | null | undefined) ?? null;

    if (ipToken?.sub && ipDeptId) {
      const allowed = await allowedIpsForDepartment(ipDeptId);
      if (allowed.length > 0) {
        const ip = clientIpFrom(req.headers, req.ip);
        if (!isIpAllowed(ip, allowed)) {
          // API는 되돌려 보낼 화면이 없다. 리디렉션을 주면 fetch가 로그인
          // HTML을 받아 "알 수 없는 오류"가 된다.
          if (pathname.startsWith('/api')) {
            return NextResponse.json(
              {
                ok: false,
                error: {
                  message:
                    '기관이 허용한 네트워크에서만 이용할 수 있습니다. 기관 내부망에서 접속해주세요.',
                },
              },
              { status: 403 }
            );
          }
          const url = req.nextUrl.clone();
          url.pathname = '/blocked';
          url.search = '';
          if (ip) url.searchParams.set('ip', ip);
          return NextResponse.redirect(url);
        }
      }
    }

    // 규정 비서 전용 기관(0144) — 로그인한 관리자는 관리 화면으로, 직원은 링크 안내로(화면만, API는 그대로). 접속 허용 IP 판정 뒤에
    if (ipToken?.sub && ipDeptId) {
      const roTarget = regulationOnlyTarget(pathname, String(ipToken.role ?? '').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'USER');
      if (roTarget && roTarget !== pathname
        && await deptSsoOnly(regulationOnlyCache, ipDeptId, (id) => readDeptRegulationOnly(restConfig(), id, dbFetch))) {
        const url = req.nextUrl.clone();
        url.pathname = roTarget;
        url.search = '';
        return NextResponse.redirect(url);
      }
    }
  }

  // ── 슈퍼관리자 경로 ───────────────────────────────────────
  if (pathname.startsWith('/super')) {
    // 로그인 페이지는 항상 통과 (pathname 헤더만 설정)
    if (pathname === '/super/login') {
      const res = NextResponse.next();
      res.headers.set('x-pathname', pathname);
      return res;
    }

    const superToken = req.cookies.get(SUPER_COOKIE)?.value;
    if (!superToken) {
      const url = req.nextUrl.clone();
      url.pathname = '/super/login';
      url.searchParams.set('redirect', pathname);
      return NextResponse.redirect(url);
    }

    // 서명·만료에 더해 계정이 지금도 활성 슈퍼관리자인지(2026-11-13)
    const valid = await superTokenActive(superToken);
    if (!valid) {
      const url = req.nextUrl.clone();
      url.pathname = '/super/login';
      url.searchParams.set('redirect', pathname);
      const res = NextResponse.redirect(url);
      // 만료된 쿠키 제거
      res.cookies.set({ name: SUPER_COOKIE, value: '', maxAge: 0, path: '/' });
      return res;
    }

    // 임시 비밀번호인 슈퍼관리자는 비밀번호 바꾸기 화면으로(2026-11-17)
    if (superMustChange(superStatusCache, superTokenSub(superToken)) && !superAllowedWhileMustChange(pathname)) {
      const url = req.nextUrl.clone();
      url.pathname = '/super/password';
      url.search = '';
      return NextResponse.redirect(url);
    }

    // pathname을 헤더로 전달 (layout에서 /super/login 제외 처리용)
    const res = NextResponse.next();
    res.headers.set('x-pathname', pathname);
    return res;
  }

  // ── 관리자 경로 ───────────────────────────────────────────
  if (pathname.startsWith('/admin')) {
    const token = await getToken({ req, secret: NEXTAUTH_SECRET });
    if (!token?.sub || token.role !== 'ADMIN') {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // ── 일반 인증 경로 ────────────────────────────────────────
  // /my(내 정보·내 사용현황·비밀번호 바꾸기)는 업무 틀(WorkShell) 밖이라 화면이 로그인으로 보내지 않았다 — 로그인 없이(또는 세션이
  // 끝난 뒤 즐겨찾기로) 열면 '불러오지 못했습니다. 새로 고쳐 주세요'만 보였다(2026-12-12)
  if (/^\/(user|my)(\/|$)/.test(pathname)) {
    const token = await getToken({ req, secret: NEXTAUTH_SECRET });
    if (!token?.sub) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('error', 'unauthenticated');
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  // **`/api`를 반드시 포함한다.** 예전 matcher는 api를 빼고 있었다. 그대로
  // 두면 화면만 막히고 `/api/chat`은 밖에서 그대로 불린다 — 차단이 있는
  // 것처럼 보이지만 실제로는 없는, 이 기능을 만들게 된 바로 그 상태다.
  matcher: [
    '/admin/:path*',
    '/user/:path*',
    '/super/:path*',
    '/api/:path*',
    // 시민 상담 창(0136) — 화면에 frame-ancestors를 건다
    '/ask/:path*',
    // 나머지 화면(점이 든 파일 주소 빼고). **백슬래시를 두 번** — JS 문자열에서 '\.'(하나)은 '.'이 되어 `.*..*`(빈 글 아닌 모든 경로)를 빼므로
    // 2026-11-27까지 이 줄은 '/' 하나에만 맞았다(직원 화면에 기관 접속 허용 IP·세션 끝내기가 걸리지 않음 — `tests/batch-0347.test.ts`)
    '/((?!_next|api|static|.*\\..*).*)',
  ],
};
