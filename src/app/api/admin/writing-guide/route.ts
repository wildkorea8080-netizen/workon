import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { BAD_BODY_MESSAGE, readJsonObject } from '@/lib/request-body';
import { logSecurityEvent } from '@/lib/security-log';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { cleanGuide, WRITING_GUIDE_MAX } from '@/lib/writer-context-spec';

export const dynamic = 'force-dynamic';
const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/** 기관 공통 작성 지침(2026-12-11, 0142) 보기 — 관리자 누구나(`canEdit`로 단추를 가름). 못 읽으면 503('없음'으로 보이지 않게) */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (!isAdminSession(session)) return fail('관리자 권한이 필요합니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return fail('기관 소속을 확인할 수 없습니다.', 403);
  const { data, error } = await supabaseAdmin.from('organizations').select('name, writing_guide').eq('id', actor.organizationId).maybeSingle();
  if (error) return fail('기관 공통 작성 지침을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  const row = data as { name: string | null; writing_guide: string | null } | null;
  return NextResponse.json({ ok: true, data: { orgName: row?.name ?? null, guide: row?.writing_guide ?? '', canEdit: actor.managesWholeOrganization && !session.user.isImpersonating } });
}

/**
 * 저장 `{ guide }` — 빈 글이면 지운다. 기관 전체 관리자만(모든 비서·앱에 붙으므로), 대리 접근 중 403. 보안 로그(low — 글자 수만)
 */
export async function PUT(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (!isAdminSession(session)) return fail('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  if (body.guide !== null && body.guide !== undefined && typeof body.guide !== 'string') return fail('지침은 글로 보내 주세요.', 400);
  const guide = cleanGuide(body.guide);
  if (guide && guide.length > WRITING_GUIDE_MAX) return fail(`지침은 ${WRITING_GUIDE_MAX.toLocaleString('ko-KR')}자까지 적을 수 있습니다.`, 400);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.managesWholeOrganization || !actor.organizationId) return fail('기관 공통 작성 지침은 기관 전체 관리자(최상위 부서 소속)만 바꿀 수 있습니다.', 403);
  const { error } = await supabaseAdmin.from('organizations').update({ writing_guide: guide }).eq('id', actor.organizationId);
  if (error) return fail('지침을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  await logSecurityEvent(actor.departmentId, actor.userId, 'org_writing_guide_changed', { organization_id: actor.organizationId, chars: guide?.length ?? 0 }, 'low');
  return NextResponse.json({ ok: true, data: { guide: guide ?? '' } });
}
