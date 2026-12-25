import { NextRequest, NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { nextRetentionPolicy, retentionStartsAt, validRetentionDays } from '@/lib/conversation-retention-spec';
import { logSecurityEvent } from '@/lib/security-log';

export const dynamic = 'force-dynamic';

/**
 * 대화 보관 기간(2026-12-25, 0147) — 기관 전체 관리자만 보고 바꾼다. `{ days: 90|180|365|730|1095 | null }`.
 * 켜거나 기간을 줄이면 그때부터 7일은 지우지 않는다(켜는 순간 오래된 대화가 한꺼번에 사라지지 않게). 끄면 둘 다 비운다.
 * 대화를 되돌릴 수 없게 지우는 설정이라 대리 접근 중에는 못 바꾸고, 보안 로그 high.
 */
const COLUMNS = 'conversation_retention_days, conversation_retention_since';
type Row = { conversation_retention_days: number | null; conversation_retention_since: string | null };

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });
const view = (row: Row) => {
  const policy = { days: row.conversation_retention_days ?? null, since: row.conversation_retention_since ?? null };
  return { ...policy, startsAt: retentionStartsAt(policy) };
};

/** 기관 전체 관리자의 범위 — 관리자 검사는 핸들러마다 직접 한다(`route-auth.test.ts`가 핸들러 본문을 본다) */
async function wholeOrgScope(session: Session) {
  const scope = await actorScopeOr503(session);
  if (scope instanceof Response) return scope;
  if (!scope?.managesWholeOrganization || !scope.organizationId) return fail('기관 전체 관리자(최상위 부서 소속)만 볼 수 있습니다.', 403);
  return { scope, organizationId: scope.organizationId };
}

export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return fail('관리자 권한이 필요합니다.', 403);
  const who = await wholeOrgScope(session);
  if (who instanceof Response) return who;
  const { data, error } = await supabaseAdmin.from('organizations').select(COLUMNS).eq('id', who.organizationId).maybeSingle();
  if (error || !data) return fail('지금 설정을 불러오지 못했습니다.', 503);
  return NextResponse.json({ ok: true, data: view(data as Row) });
}

export async function PUT(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return fail('관리자 권한이 필요합니다.', 403);
  const who = await wholeOrgScope(session);
  if (who instanceof Response) return who;
  if (session.user.isImpersonating) return fail('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const days = body.days;
  if (days !== null && !validRetentionDays(days)) return fail('기간은 90일·180일·1년·2년·3년 중 하나이거나 끄기여야 합니다.', 400);

  // 지금 값을 못 읽으면 저장하지 않는다(켠 때를 잘못 정하면 유예 없이 지울 수 있다)
  const before = await supabaseAdmin.from('organizations').select(COLUMNS).eq('id', who.organizationId).maybeSingle();
  if (before.error || !before.data) return fail('지금 설정을 불러오지 못해 저장하지 않았습니다.', 503);
  const was = before.data as Row;
  const next = nextRetentionPolicy({ days: was.conversation_retention_days ?? null, since: was.conversation_retention_since ?? null }, days, new Date().toISOString());
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .update({ conversation_retention_days: next.days, conversation_retention_since: next.since })
    .eq('id', who.organizationId)
    .select(COLUMNS)
    .single();
  if (error || !data) return fail('저장하지 못했습니다.', 500);

  if ((was.conversation_retention_days ?? null) !== next.days) {
    await logSecurityEvent(who.scope.departmentId, session.user.id, 'conversation_retention_changed', { before_days: was.conversation_retention_days ?? null, after_days: next.days }, 'high');
  }
  return NextResponse.json({ ok: true, data: view(data as Row) });
}
