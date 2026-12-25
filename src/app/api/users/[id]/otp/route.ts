import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { managedDepartmentIdsOr503 } from '@/lib/managed-scope-response';
import { resetOtp } from '@/lib/otp-enroll';
import { logSecurityEvent } from '@/lib/security-log';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/**
 * 직원의 2단계 인증 풀기(0148) — 휴대폰을 잃었거나 바꾼 직원. 관리 범위(자기 부서 + 하위) 안의 직원만.
 * 본인 것은 이 길로 풀지 않는다(내 화면에서 비밀번호와 숫자로 끈다) — 단 대리 접근 중에는 된다:
 * 하나뿐인 관리자가 휴대폰을 잃으면 서비스 운영자가 대리 접근으로 들어와 푼다(기록에 대리 접근 표시).
 * 풀면 그 직원은 비밀번호만으로 로그인하고, 다시 쓰려면 새로 등록한다. 보안 로그 high.
 */
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerAuthSession();
    if (!session?.user?.id || !isAdminSession(session)) return fail('관리자 권한이 필요합니다.', 403);
    const adminDeptId = session.user.departmentId;
    if (!adminDeptId) return fail('부서 정보를 찾을 수 없습니다.', 403);
    const impersonating = Boolean(session.user.isImpersonating);
    if (params.id === session.user.id && !impersonating) return fail("본인의 2단계 인증은 '비밀번호·로그인 기록' 화면에서 끌 수 있습니다.", 400);
    const managed = await managedDepartmentIdsOr503(adminDeptId);
    if (managed instanceof Response) return managed;
    const { data: target, error } = await supabaseAdmin
      .from('users').select('id, department_id').eq('id', params.id).eq('is_super_admin', false).is('deleted_at', null).maybeSingle();
    if (error) return fail('직원 정보를 불러오지 못했습니다.', 503);
    if (!target || !target.department_id || !managed.includes(target.department_id)) return fail('관리 권한이 없는 직원입니다.', 403);

    const result = await resetOtp(target.id);
    if (!result.ok) return fail(result.message, result.status);
    await logSecurityEvent(adminDeptId, session.user.id, 'otp_reset_by_admin', { target_user_id: target.id, ...(impersonating ? { impersonating: true } : {}) }, 'high');
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[users otp DELETE]', (err as { code?: string })?.code ?? 'error');
    return fail('오류가 발생했습니다.', 500);
  }
}
