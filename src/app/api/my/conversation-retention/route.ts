import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { validRetentionDays } from '@/lib/conversation-retention-spec';

export const dynamic = 'force-dynamic';

/** 내 기관의 대화 보관 기간(0147) — 대화 목록의 안내에 쓴다. 기간(일)만 돌려준다(꺼져 있으면 null) */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: { message: '인증이 필요합니다.' } }, { status: 401 });
  const scope = await actorScopeOr503(session);
  if (scope instanceof Response) return scope;
  if (!scope?.organizationId) return NextResponse.json({ ok: true, data: { days: null } });
  const { data, error } = await supabaseAdmin.from('organizations').select('conversation_retention_days').eq('id', scope.organizationId).maybeSingle();
  if (error) return NextResponse.json({ ok: false, error: { message: '지금 보관 기간을 불러오지 못했습니다.' } }, { status: 503 });
  const days = (data as { conversation_retention_days?: number | null } | null)?.conversation_retention_days ?? null;
  return NextResponse.json({ ok: true, data: { days: validRetentionDays(days) ? days : null } });
}
