import { NextRequest } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { defaultWorkContext, getWorkActor, handleWork, ok, readJson, UNAUTHORIZED, NO_ACTOR } from '@/lib/work/server';
import * as svc from '@/lib/work/services';

export const dynamic = 'force-dynamic';

/** 함께 작업하는 사람 — 보기는 작업을 읽을 수 있는 사람, 더하기·빼기는 만든 사람만(권한은 서비스가 다시 본다) */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    return ok(await svc.listTaskMembers(ctx, actor, params.id));
  });
}

/** 더하기·역할 바꾸기 { email, role: 'viewer' | 'editor' | 'reviewer' } */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    const body = await readJson(request);
    return ok(await svc.setTaskMember(ctx, actor, params.id, { email: body.email, role: body.role }));
  });
}

/** 빼기 ?user=<직원 id> */
export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    return ok(await svc.removeTaskMember(ctx, actor, params.id, request.nextUrl.searchParams.get('user') ?? ''));
  });
}
