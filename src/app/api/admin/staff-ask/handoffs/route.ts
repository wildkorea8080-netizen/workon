import { NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { listHandoffs } from '@/lib/staff-ask/handoff';

export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

/**
 * 직원이 남긴 질문 목록(2026-12-24, 0145) — 기관 전체 관리자만. 직원 창에서 근거를 못 찾은 답 아래 '담당자에게 질문 남기기'로
 * 남긴 글(이름·연락처는 직원이 적었을 때만), 최근 200건. 못 읽으면 빈 목록이 아니라 503
 */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError('직원이 남긴 질문은 기관 전체 관리자(최상위 부서 소속)만 봅니다.', 403);
  try {
    const items = await listHandoffs(actor.organizationId);
    return NextResponse.json({ ok: true, data: { items, canManage: !session.user.isImpersonating } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return jsonError('직원이 남긴 질문을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
