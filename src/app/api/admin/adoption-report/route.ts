import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getActorScope } from '@/lib/actor-scope';
import { adoptionRows, currentMonth, monthRange, parseMonth, previousMonth, readAdoptionStats } from '@/lib/adoption-report';
import { adoptionHwpxHeaders, adoptionReportHwpxFile } from '@/lib/adoption-report-hwpx';

export const dynamic = 'force-dynamic';

/**
 * 월별 도입 현황 보고서(0056) — 기관 관리자만. `?month=YYYY-MM`(한국 시간 달, 비우면 이번 달)과 그 전월을 DB 함수로 센다.
 * 범위는 관리자의 관리 범위(자기 부서 + 하위)이고, 숫자만 돌려준다(직원·질문 원문·결과 글 없음).
 * (2026-12-25) `format=hwpx`면 같은 줄을 한글 파일로. 직원 바로 묻기 답변 수는 사용 기록에서 센다(이어 물을 질문 호출은 `kind` 표시로 뺌).
 */
function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
    const actor = await getActorScope(session!);
    if (!actor?.organizationId || !actor.managedDepartmentIds.length) return jsonError('소속 부서가 지정되지 않았습니다.', 403);

    const raw = request.nextUrl.searchParams.get('month');
    const month = raw ? parseMonth(raw) : currentMonth(Date.now());
    if (!month) return jsonError('달은 2026-11처럼 적어 주세요.', 400);
    if (month > currentMonth(Date.now())) return jsonError('아직 오지 않은 달입니다.', 400);
    const previous = previousMonth(month);

    const call = async (m: string) => {
      const { from, to } = monthRange(m);
      const { data, error } = await supabaseAdmin.rpc('adoption_report', {
        p_organization_id: actor.organizationId, p_department_ids: actor.managedDepartmentIds, p_from: from, p_to: to,
      });
      if (error) throw new Error(error.message);
      return readAdoptionStats(data);
    };
    // 직원 바로 묻기(로그인 없는 창) 답변 수 — 사람이 없는 기록이라 DB 함수의 직원·질문 수에 들지 않는다
    const staffAnswers = async (m: string) => {
      const { from, to } = monthRange(m);
      const { count, error } = await supabaseAdmin.from('usage_logs').select('id', { count: 'exact', head: true })
        .eq('action', 'staff_ask').in('department_id', actor.managedDepartmentIds).is('details->>kind', null)
        .gte('created_at', from).lt('created_at', to);
      if (error) throw error;
      if (count === null) throw new Error('staff_ask count');
      return count;
    };
    const [current, prior, staffNow, staffPrior] = await Promise.all([call(month), call(previous), staffAnswers(month), staffAnswers(previous)]);
    const data = {
      month, previous,
      departments: actor.managedDepartmentIds.length,
      partial: month === currentMonth(Date.now()),
      rows: adoptionRows(current, prior, { value: staffNow, previous: staffPrior }),
    };
    if (request.nextUrl.searchParams.get('format') === 'hwpx') {
      const org = await supabaseAdmin.from('organizations').select('name').eq('id', actor.organizationId).maybeSingle();
      if (org.error) throw org.error;
      const file = await adoptionReportHwpxFile({ ...data, organizationName: org.data?.name ?? null, createdAt: new Date() });
      if (!file.ok) return jsonError(file.message, file.status);
      return new NextResponse(new Uint8Array(file.bytes), { headers: adoptionHwpxHeaders(month) });
    }
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error('[adoption-report]', error);
    return jsonError('도입 현황을 집계하지 못했습니다.', 500);
  }
}
