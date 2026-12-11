import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { pagedRows } from '@/lib/paged-select';
import { planAgentOrder, AGENT_ORDER_MAX } from '@/lib/agent-order';

export const dynamic = 'force-dynamic';

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

/**
 * 비서 표시 순서 저장(2026-12-11) — 직원의 '비서·앱' 목록과 대화의 비서 고르기가 이 순서(`agents.display_order`, 같으면 이름순)로 보인다.
 * 기관 전체에 보이는 순서라 기관 전체 관리자만, 대리 접근 중 403. 보낸 순서대로 0부터 매기고, 목록에 없던 이 기관의 공식·부서 비서는
 * 지금 순서대로 그 뒤에 둔다(같은 값이 겹쳐 자리가 흔들리지 않게). 운영 값이라 판을 남기지 않는다(직접 update 허용 칸)
 */
export async function PUT(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return fail('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const scope = await actorScopeOr503(session);
  if (scope instanceof Response) return scope;
  if (!scope?.managesWholeOrganization || !scope.organizationId) return fail('비서 순서는 기관 전체 관리자(최상위 부서 소속)만 바꿀 수 있습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const order = body.order;
  if (!Array.isArray(order) || order.length === 0 || order.length > AGENT_ORDER_MAX) return fail('순서 정보가 올바르지 않습니다.', 400);

  const read = await pagedRows<{ id: string; display_order: number | null; name: string }>((a, b, w) =>
    supabaseAdmin.from('agents').select('id, display_order, name', w ? { count: 'exact' } : undefined)
      .eq('organization_id', scope.organizationId!).is('deleted_at', null).in('tier', ['official', 'department'])
      .order('display_order', { ascending: true }).order('name', { ascending: true }).order('id').range(a, b));
  if (read.error || read.truncated) return fail('비서 목록을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);

  const plan = planAgentOrder(order, read.data);
  if (!plan.ok) return fail(plan.message, plan.status);
  for (const { id, display_order } of plan.updates) {
    const { error } = await supabaseAdmin.from('agents').update({ display_order }).eq('id', id).eq('organization_id', scope.organizationId);
    if (error) return fail('순서를 다 저장하지 못했습니다. 목록을 새로 고친 뒤 다시 해 주세요.', 500);
  }
  return NextResponse.json({ ok: true, data: { updated: plan.updates.length } });
}
