import { NextRequest } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { defaultWorkContext, getWorkActor, handleWork, ok, fail, readJson, UNAUTHORIZED, NO_ACTOR } from '@/lib/work/server';
import * as admin from '@/lib/work/admin';
import { logSecurityEvent } from '@/lib/security-log';

export const dynamic = 'force-dynamic';

/** 떠난 직원의 업무 작업을 동료에게 넘기기 { email, reason } — 기관 전체 관리자만(서비스가 다시 본다) */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    if (!isAdminSession(session)) return fail('FORBIDDEN', '기관 관리자만 할 수 있습니다.', 403);
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    const body = await readJson(request);
    const done = await admin.reassignOrphanTask(ctx, actor, params.id, { email: body.email, reason: body.reason });
    await logSecurityEvent(
      actor.departmentId,
      actor.userId,
      'work_task_reassigned',
      { task_id: params.id, from_user_id: done.from, target_user_id: done.to, reason: typeof body.reason === 'string' ? body.reason.trim() : '' },
      'high',
    );
    return ok({ reassigned: true });
  });
}
