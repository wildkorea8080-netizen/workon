import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { defaultWorkContext, getWorkActor, handleWork, ok, fail, UNAUTHORIZED, NO_ACTOR } from '@/lib/work/server';
import * as admin from '@/lib/work/admin';

export const dynamic = 'force-dynamic';

/** 관리 범위의 최근 30일 실패한 업무 실행(2026-12-06) — 업무·단계·안전한 오류 문구·부서·요청자 이름만(작업 제목·원문 없음) */
export async function GET() {
  return handleWork(async () => {
    const session = await getServerAuthSession();
    if (!session?.user?.id) return UNAUTHORIZED();
    if (!isAdminSession(session)) return fail('FORBIDDEN', '기관 관리자만 할 수 있습니다.', 403);
    const ctx = defaultWorkContext();
    const actor = await getWorkActor(session, ctx);
    if (!actor) return NO_ACTOR();
    return ok(await admin.listFailedRuns(ctx, actor));
  });
}
