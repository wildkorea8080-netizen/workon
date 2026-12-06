import { NextRequest } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { defaultWorkContext, getWorkActor, handleWork, ok, UNAUTHORIZED, NO_ACTOR } from '@/lib/work/server';
import * as svc from '@/lib/work/services';

export const dynamic = 'force-dynamic';

/** 원자료 지우기 — 고칠 수 있는 사람만, 처리 중이 아닐 때만. 이미 만든 판·파일은 그대로, 다음 초안 만들기부터 빠진다 */
export async function DELETE(_request: NextRequest, { params }: { params: { id: string; sourceId: string } }) {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    return ok(await svc.deleteSource(ctx, actor, params.id, params.sourceId));
  });
}
