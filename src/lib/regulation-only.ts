// src/lib/regulation-only.ts
// 기관 '규정 비서 전용'(0144, 2026-12-16) — 잎 파일(미들웨어·화면·서버가 함께 쓴다, 아무것도 import하지 않는다).
//
// 직원은 그룹웨어 링크(/staff)로 규정 비서만 쓰고 관리자만 로그인하는 기관. 켜진 기관에 로그인하면:
// - 관리자: 직원 화면(업무 홈·앱·AI 대화·작업함·결과물·양식)과 관리자 대시보드 → '직원 바로 묻기'로 보낸다
// - 직원: 직원 화면 → 링크로 쓰라는 안내 화면(`/link-only`)
// - 관리자 메뉴는 REGULATION_ONLY_ADMIN_HREFS만 보인다. 다른 관리자 화면도 주소로는 열린다(가릴 뿐 지우지 않는다)
// API는 막지 않는다 — 화면을 줄이는 기능이지 권한이 아니다.

export const REGULATION_ONLY_ADMIN_HOME = '/admin/staff-ask';
export const REGULATION_ONLY_STAFF_PAGE = '/link-only';

/** 관리자 메뉴에 남길 화면 */
export const REGULATION_ONLY_ADMIN_HREFS: readonly string[] = [
  '/admin/staff-ask',
  '/admin/documents',
  '/admin/agents',
  '/admin/users',
  '/admin/organization',
];

/** 직원 화면 — 정확히 '/'와 이 접두 */
const STAFF_APP_PREFIXES = ['/chat', '/apps', '/assistants', '/tasks', '/files', '/templates', '/user'];

function underPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** 이 화면 요청을 어디로 보낼지 — 보낼 곳이 없으면 null(켜졌는지는 부르는 쪽이 본다). API·관리자 하위 화면·내 정보·로그인 화면은 null */
export function regulationOnlyTarget(pathname: string, role: 'ADMIN' | 'USER'): string | null {
  if (pathname.startsWith('/api')) return null;
  const staffApp = pathname === '/' || STAFF_APP_PREFIXES.some((p) => underPrefix(pathname, p));
  if (role === 'ADMIN') {
    if (staffApp || pathname === '/admin' || pathname === '/admin/') return REGULATION_ONLY_ADMIN_HOME;
    return null;
  }
  return staffApp ? REGULATION_ONLY_STAFF_PAGE : null;
}

/** 관리자 메뉴 거르기 */
export function regulationOnlyNav<T extends { href: string }>(items: readonly T[], regulationOnly: boolean): T[] {
  return regulationOnly ? items.filter((i) => REGULATION_ONLY_ADMIN_HREFS.includes(i.href)) : [...items];
}
