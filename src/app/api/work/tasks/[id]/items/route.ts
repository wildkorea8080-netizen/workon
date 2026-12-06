import { NextRequest } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { defaultWorkContext, getWorkActor, handleWork, ok, readJson, UNAUTHORIZED, NO_ACTOR } from '@/lib/work/server';
import * as svc from '@/lib/work/services';

export const dynamic = 'force-dynamic';

/** 뽑은 항목 고치기 { baseVersion, itemId, values?, type? } 또는 줄 빼기 { baseVersion, itemId, remove: true } — 새 판 + 파일 만들기, 기준 판이 바뀌었으면 409 */
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    const body = await readJson(request);
    return ok(await svc.editItems(ctx, actor, params.id, { baseVersion: body.baseVersion, itemId: body.itemId, values: body.values, type: body.type, remove: body.remove }));
  });
}
