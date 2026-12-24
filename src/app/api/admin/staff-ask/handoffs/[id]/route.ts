import { NextResponse, type NextRequest } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { deleteHandoff, setHandoffHandled } from '@/lib/staff-ask/handoff';

export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}
const NOT_FOUND = '남긴 질문을 찾을 수 없습니다.';
const WHOLE_ONLY = '직원이 남긴 질문은 기관 전체 관리자(최상위 부서 소속)만 다룹니다.';

/** 직원이 남긴 질문 하나(2026-12-24, 0145) — PATCH `{ handled }` 처리함 표시·풀기, DELETE 지우기. 기관 전체 관리자만·대리 접근 403·이 기관의 것만(아니면 404) */
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError(WHOLE_ONLY, 403);
  const body = await readJsonObject(request);
  if (!body) return jsonError(BAD_BODY_MESSAGE, 400);
  if (typeof body.handled !== 'boolean') return jsonError('handled는 참·거짓이어야 합니다.', 400);
  try {
    const changed = await setHandoffHandled(actor.organizationId, params.id, body.handled);
    if (!changed) return jsonError(NOT_FOUND, 404);
    return NextResponse.json({ ok: true, data: { handled: body.handled } });
  } catch {
    return jsonError('처리 표시를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 지울 수 없습니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError(WHOLE_ONLY, 403);
  try {
    const removed = await deleteHandoff(actor.organizationId, params.id);
    if (!removed) return jsonError(NOT_FOUND, 404);
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError('지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
