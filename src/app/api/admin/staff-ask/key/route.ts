import { NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { logSecurityEvent } from '@/lib/security-log';
import { APP_URL } from '@/lib/config';
import { issueStaffKey, staffAdminDeps } from '@/lib/staff-ask/admin';

export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

/**
 * 직원 바로 묻기 링크 새로 만들기(0143) — 기관 전체 관리자만, 대리 접근 403. 새 열쇠를 만들면 **옛 링크는 그 순간 끊긴다**.
 * 링크(`/staff#k=열쇠`)는 이 응답에서 한 번만 준다 — DB에는 SHA-256만. 보안 로그 high(열쇠 없이)
 */
export async function POST() {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 링크를 만들 수 없습니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError('직원 바로 묻기는 기관 전체 관리자(최상위 부서 소속)만 다룹니다.', 403);
  let r;
  try {
    r = await issueStaffKey(actor.organizationId, staffAdminDeps());
  } catch {
    return jsonError('링크를 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
  await logSecurityEvent(actor.departmentId, actor.userId, 'staff_ask_key_issued', { replaced: r.replaced }, 'high');
  const link = `${APP_URL.replace(/\/+$/, '')}/staff#k=${r.key}`;
  return NextResponse.json({ ok: true, data: { link } }, { headers: { 'Cache-Control': 'private, no-store' } });
}
