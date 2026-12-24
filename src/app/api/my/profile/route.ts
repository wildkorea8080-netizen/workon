import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { readWriterContext } from '@/lib/writer-context';
import { parseProfile } from '@/lib/writer-context-spec';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/**
 * 내 정보(2026-12-11, 0142) — AI가 메일·공문의 보내는 사람·서명에 쓰는 값. 세션 본인 것만.
 * 기관·부서·이름·이메일은 보기만(관리자가 정함), 직위·연락처는 본인이 고친다. 못 읽으면 503
 */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  const departmentId = session.user.departmentId;
  if (!departmentId) return fail('소속 부서를 확인할 수 없습니다.', 403);
  const ctx = await readWriterContext(session.user.id, departmentId);
  if (!ctx) return fail('내 정보를 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  return NextResponse.json({ ok: true, data: { orgName: ctx.orgName, departmentName: ctx.departmentName, name: ctx.name, email: ctx.email, jobTitle: ctx.jobTitle, phone: ctx.phone, hasOrgGuide: !!ctx.orgGuide } });
}

/** 저장 { jobTitle, phone } — 비우면 지운다. 대리 접근 중에는 바꾸지 않는다(그 직원의 개인 정보라) */
export async function PUT(request: Request) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 내 정보를 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const parsed = parseProfile(body);
  if (!parsed.ok) return fail(parsed.message, 400);
  // 옛 직책 칸(position)도 같게 — 비우면 둘 다 지운다.
  // (2026-12-25) 이 주석이 update 줄 끝에 붙어 아래 조건이 주석이 됐었다 — 조건 없는 update라 DB가 거절해 저장이 늘 실패했다
  const { error } = await supabaseAdmin.from('users').update({ job_title: parsed.jobTitle, position: parsed.jobTitle, phone: parsed.phone })
    .eq('id', session.user.id).is('deleted_at', null);
  if (error) return fail('지금 내 정보를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  return NextResponse.json({ ok: true, data: { jobTitle: parsed.jobTitle, phone: parsed.phone } });
}
