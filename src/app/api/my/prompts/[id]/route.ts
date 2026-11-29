import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { deleteSavedPrompt } from '@/lib/saved-prompts';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/** 자주 쓰는 문구 지우기(2026-11-29, 0138) — 내 것만, 아니면 404 */
export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 자주 쓰는 문구를 지울 수 없습니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return fail('문구를 찾을 수 없습니다.', 404);
  try {
    const r = await deleteSavedPrompt({ userId: actor.userId, organizationId: actor.organizationId }, params.id);
    return r === 'ok' ? NextResponse.json({ ok: true, data: { id: params.id } }) : fail('문구를 찾을 수 없습니다.', 404);
  } catch (err) {
    console.error('자주 쓰는 문구 지우기 오류:', (err as { code?: string })?.code ?? 'unknown');
    return fail('지금 문구를 지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
