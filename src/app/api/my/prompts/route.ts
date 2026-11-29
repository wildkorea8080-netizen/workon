import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { addSavedPrompt, listSavedPrompts } from '@/lib/saved-prompts';
import { cleanPromptBody, cleanPromptTitle, SAVED_PROMPT_BODY_MAX, SAVED_PROMPT_MAX, SAVED_PROMPT_TITLE_MAX, SAVED_PROMPTS_UNREAD } from '@/lib/saved-prompts-spec';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/** 자주 쓰는 문구(2026-11-29, 0138) — 세션 본인의 것만. 못 읽으면 503('없음'으로 보이지 않게) */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return NextResponse.json({ ok: true, data: [] });
  try {
    return NextResponse.json({ ok: true, data: await listSavedPrompts({ userId: actor.userId, organizationId: actor.organizationId }) });
  } catch (err) {
    console.error('자주 쓰는 문구 읽기 오류:', (err as { code?: string })?.code ?? 'unknown');
    return fail(SAVED_PROMPTS_UNREAD, 503);
  }
}

/** 더하기 { title, body } — 대리 접근 중에는 남기지 않는다(그 직원의 개인 자료라) */
export async function POST(request: Request) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 자주 쓰는 문구를 저장할 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const title = cleanPromptTitle(body.title);
  if (!title) return fail(`이름은 1~${SAVED_PROMPT_TITLE_MAX}자로 적어 주세요.`, 400);
  const text = cleanPromptBody(body.body);
  if (!text) return fail(`문구는 1~${SAVED_PROMPT_BODY_MAX.toLocaleString()}자로 적어 주세요.`, 400);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return fail('기관 소속을 확인할 수 없습니다.', 403);
  try {
    const r = await addSavedPrompt({ userId: actor.userId, organizationId: actor.organizationId }, { title, body: text });
    if (!r.ok) return r.reason === 'full' ? fail(`자주 쓰는 문구는 ${SAVED_PROMPT_MAX}개까지 둘 수 있습니다. 쓰지 않는 것을 지워 주세요.`, 409) : fail('같은 이름의 문구가 이미 있습니다.', 409);
    return NextResponse.json({ ok: true, data: r.prompt }, { status: 201 });
  } catch (err) {
    console.error('자주 쓰는 문구 저장 오류:', (err as { code?: string })?.code ?? 'unknown');
    return fail('지금 문구를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
