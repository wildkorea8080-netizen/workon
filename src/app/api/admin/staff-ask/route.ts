import { NextResponse, type NextRequest } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { logSecurityEvent } from '@/lib/security-log';
import { loadStaffAdmin, readRegulationOnly, saveStaffSettings, staffAdminDeps } from '@/lib/staff-ask/admin';

export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}
const UNREAD = '직원 바로 묻기 설정을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
const WHOLE_ONLY = '직원 바로 묻기는 기관 전체 관리자(최상위 부서 소속)만 다룹니다.';

/**
 * 직원 바로 묻기 링크 설정(2026-12-15, 0143) — 기관 전체 관리자만(managesWholeOrganization).
 * GET = 켜짐·사유·고른 비서·하루 상한·링크 있음·오늘 질문 수·고를 수 있는 비서, PUT = 저장(대리 접근 403, 보안 로그 high)
 */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError(WHOLE_ONLY, 403);
  try {
    const regulationOnly = await readRegulationOnly(actor.organizationId);
    const view = await loadStaffAdmin(actor.organizationId, staffAdminDeps(), { regulationOnly });
    return NextResponse.json({ ok: true, data: { ...view, canManage: !session.user.isImpersonating } });
  } catch {
    return jsonError(UNREAD, 503);
  }
}

export async function PUT(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 직원 바로 묻기를 바꿀 수 없습니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError(WHOLE_ONLY, 403);
  const body = await readJsonObject(request);
  if (!body) return jsonError(BAD_BODY_MESSAGE, 400);
  let r;
  try {
    const regulationOnly = await readRegulationOnly(actor.organizationId);
    r = await saveStaffSettings(actor.organizationId, body, staffAdminDeps(), { regulationOnly });
  } catch {
    return jsonError('직원 바로 묻기 설정을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
  if (!r.ok) return jsonError(r.message, r.status);
  await logSecurityEvent(actor.departmentId, actor.userId, 'staff_ask_changed', {
    enabled: r.enabled, ...(r.switched ? { switched: r.switched } : {}),
    ...(typeof body.reason === 'string' && body.reason.trim() ? { reason: body.reason.trim().slice(0, 300) } : {}),
    agents: Array.isArray(body.agentIds) ? body.agentIds.length : undefined, daily_cap: typeof body.dailyCap === 'number' ? body.dailyCap : undefined,
  }, 'high');
  return NextResponse.json({ ok: true, data: { enabled: r.enabled, restoredAgents: r.restoredAgents } });
}
