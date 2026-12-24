import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminFromRequest } from '@/lib/super-auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { seatDeps } from '@/lib/user-seats';
import { countedAgents } from '@/lib/agent-seats';
import { kstMonthStart } from '@/lib/kst-time';
import { writeAuditRow } from '@/lib/audit-write';
import { parseStaffCapMax } from '@/lib/staff-ask/spec';
import { contractToRestore, reportContractSync, type ContractLite } from '@/lib/contract-sync';
import { dbErrorText } from '@/lib/db-error-text';
import { PLANS } from '@/lib/plans';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const admin = getSuperAdminFromRequest(request);
  if (!admin) return NextResponse.json({ ok: false, error: '인증 필요' }, { status: 401 });

  try {
    // 깨진 요청은 400(2026-11-19 — 예전엔 500)
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return NextResponse.json({ ok: false, error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
    const { status, plan, notes, monthly_token_limit, regulation_only, staff_ask_cap_max } = body as Record<string, unknown>;
    // 직원 바로 묻기 하루 상한의 최댓값(0146, 2026-12-24) — 요금 구간에 맞춰 운영자만 정한다. null이면 제한 없음
    const capMax = staff_ask_cap_max === undefined ? undefined : parseStaffCapMax(staff_ask_cap_max);
    if (capMax && !capMax.ok) return NextResponse.json({ ok: false, error: capMax.message }, { status: 400 });
    // 규정 비서 전용(0144, 2026-12-16) — 참·거짓만
    if (regulation_only !== undefined && typeof regulation_only !== 'boolean')
      return NextResponse.json({ ok: false, error: '규정 비서 전용 값은 참·거짓이어야 합니다.' }, { status: 400 });
    const { id } = params;
    // 메모는 글 1,000자까지(빈 글은 지움)
    if (notes !== undefined && notes !== null && !(typeof notes === 'string' && notes.length <= 1000))
      return NextResponse.json({ ok: false, error: '메모는 1,000자까지 적을 수 있습니다.' }, { status: 400 });
    // 상태는 정해 둔 넷만(2026-11-17 — 예전엔 아무 글이나 받았다)
    if (status !== undefined && !(typeof status === 'string' && ['trial', 'active', 'suspended', 'terminated'].includes(status)))
      return NextResponse.json({ ok: false, error: '기관 상태 값이 올바르지 않습니다.' }, { status: 400 });
    // 요금제는 정해 둔 것만(2026-11-18)
    if (plan !== undefined && !(typeof plan === 'string' && Object.prototype.hasOwnProperty.call(PLANS, plan)))
      return NextResponse.json({ ok: false, error: '요금제 값이 올바르지 않습니다.' }, { status: 400 });
    // 월 토큰 한도(2026-11-18) — 사용량 화면의 '한도 증량'이 이 값을 보내는데 예전엔 받지 않아 저장된 척만 했다. 0이면 무제한(`checkTokenLimit`)
    const tokenLimit = parseTokenLimit(monthly_token_limit);
    if (tokenLimit === 'invalid')
      return NextResponse.json({ ok: false, error: '월 토큰 한도는 0(무제한) 이상의 정수여야 합니다.' }, { status: 400 });

    // 못 읽으면 503, 없으면 404(2026-11-19 — 예전 `.single()`은 읽기 오류도 '없음'으로 보았다)
    const { data: before, error: beforeError } = await supabaseAdmin
      .from('organizations')
      .select('id, name, status, plan, monthly_token_limit, regulation_only, staff_ask_cap_max')
      .eq('id', id)
      .maybeSingle();

    if (beforeError) {
      return NextResponse.json({ ok: false, error: '기관을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }, { status: 503 });
    }
    if (!before) {
      return NextResponse.json({ ok: false, error: '기관을 찾을 수 없습니다.' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (status !== undefined) updateData.status = status;
    if (plan    !== undefined) updateData.plan   = plan;
    if (notes   !== undefined) updateData.notes  = typeof notes === 'string' && notes.trim() ? notes : null;
    if (tokenLimit !== undefined) updateData.monthly_token_limit = tokenLimit;
    if (regulation_only !== undefined) updateData.regulation_only = regulation_only;
    if (capMax?.ok) updateData.staff_ask_cap_max = capMax.value;

    const { data: updated, error } = await supabaseAdmin
      .from('organizations')
      .update(updateData)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!updated) return NextResponse.json({ ok: false, error: '기관을 찾을 수 없습니다.' }, { status: 404 });

    // 정지·종료 시 active 계약을 해지(2026-11-19 — 예전엔 종료한 기관의 계약이 그대로 active라 매출·한도 판정에 남았다), 다시 활성화하면 계약 하나만 되살린다(2026-11-17 — 예전에는 해지된 계약을 모두 되살려
    // 오래전에 끝난 계약까지 active가 되고 매출 합계가 부풀었다). 실패는 기관 변경을 되돌리지 않고 경고로
    let warning: string | undefined;
    if (status === 'suspended' || status === 'terminated') {
      const { error: cancelErr } = await supabaseAdmin
        .from('contracts')
        .update({ status: 'cancelled' })
        .eq('organization_id', id)
        .eq('status', 'active');
      if (cancelErr) warning = await reportContractSync(status === 'terminated' ? 'contract_cancel_after_org_terminate' : 'contract_cancel_after_org_suspend', id, cancelErr.code ?? 'error');
    }
    if (status === 'active') {
      const { data: contracts, error: readErr } = await supabaseAdmin
        .from('contracts')
        .select('id, status, started_at, expires_at')
        .eq('organization_id', id)
        .in('status', ['active', 'cancelled']);
      const restoreId = readErr ? null : contractToRestore((contracts ?? []) as ContractLite[]);
      const { error: restoreErr } = restoreId
        ? await supabaseAdmin.from('contracts').update({ status: 'active' }).eq('id', restoreId).eq('status', 'cancelled')
        : { error: readErr };
      if (restoreErr) warning = await reportContractSync('contract_restore_after_org_active', id, restoreErr.code ?? 'error');
    }

    // 감사 로그
    await writeAuditRow('super_admin_logs', {
      admin_user_id: admin.sub,
      action: status === 'suspended' ? 'org_suspended' : status === 'terminated' ? 'org_terminated' : 'org_updated',
      target_type: 'organization',
      target_id: id,
      before_data: before,
      after_data: updateData,
    }, status === 'suspended' ? 'org_suspended' : status === 'terminated' ? 'org_terminated' : 'org_updated');

    return NextResponse.json({ ok: true, data: updated, ...(warning ? { warning } : {}) });
  } catch (err: any) {
    console.error('[super/organizations PATCH]', err);
    return NextResponse.json({ ok: false, error: dbErrorText(err) }, { status: 500 });
  }
}

/** 월 토큰 한도 — 없으면 undefined(안 바꿈), 0~1조 정수만 */
function parseTokenLimit(v: unknown): number | undefined | 'invalid' {
  if (v === undefined) return undefined;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000_000 ? v : 'invalid';
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const admin = getSuperAdminFromRequest(request);
  if (!admin) return NextResponse.json({ ok: false, error: '인증 필요' }, { status: 401 });

  try {
    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .select(`
        *,
        departments!departments_organization_id_fkey (id, name, slug),
        contracts (id, plan, status, started_at, expires_at, price_per_month, max_users, max_agents)
      `)
      .eq('id', params.id)
      .maybeSingle();

    // 못 읽으면 503, 없으면 404(2026-11-19)
    if (error) {
      return NextResponse.json({ ok: false, error: '기관을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }, { status: 503 });
    }
    if (!org) {
      return NextResponse.json({ ok: false, error: '기관을 찾을 수 없습니다.' }, { status: 404 });
    }

    // 한도 현황(2026-11-17 고침) — 사용자는 상한 판정과 같은 수(활성·탈퇴 안 한 계정, `user-seats.ts`),
    // 비서는 지우지 않은 비서 수(예전엔 칸이 없어 늘 0이었고 막대는 부서 수로 그렸다), 토큰은 한도 판정과 같은 DB 합(0057).
    // 못 읽은 값은 null — 0으로 보이면 '여유 있음'으로 읽힌다
    const [userCount, agentCount, tokens] = await Promise.all([
      seatDeps().activeUsers(params.id).catch(() => null),
      // 비서는 상한 판정과 같은 수(2026-12-09 — 공식·부서 비서 중 기본 세트가 아닌 것, `agent-seats.ts`)
      countedAgents(params.id, (org as { type?: string | null }).type ?? null).catch(() => null),
      (async () => {
        const { data, error: e } = await supabaseAdmin.rpc('organization_chat_tokens', { p_organization_id: params.id, p_from: kstMonthStart().toISOString() });
        return e ? null : Number(data ?? 0);
      })().catch(() => null),
    ]);

    return NextResponse.json({
      ok: true,
      data: { ...org, user_count: userCount, agent_count: agentCount, tokens_this_month: tokens },
    });
  } catch (err: any) {
    console.error('[super/organizations/:id GET]', err);
    return NextResponse.json({ ok: false, error: dbErrorText(err) }, { status: 500 });
  }
}
