import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { readChatInstructions, saveChatInstructions } from '@/lib/chat-instructions';
import { CHAT_INSTRUCTIONS_MAX, CHAT_INSTRUCTIONS_UNREAD, cleanInstructions } from '@/lib/chat-instructions-spec';

export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });

/** 내 답변 지침(2026-12-01, 0140) — 세션 본인의 것만. 못 읽으면 503('없음'으로 보이지 않게) */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  try {
    return NextResponse.json({ ok: true, data: { text: await readChatInstructions(session.user.id) } });
  } catch (err) {
    console.error('내 답변 지침 읽기 오류:', (err as { code?: string })?.code ?? 'unknown');
    return fail(CHAT_INSTRUCTIONS_UNREAD, 503);
  }
}

/** 저장 { text } — 빈 글이면 지운다. 대리 접근 중에는 바꾸지 않는다(그 직원의 개인 자료라) */
export async function PUT(request: Request) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return fail('인증이 필요합니다.', 401);
  if (session.user.isImpersonating) return fail('대리 접근 중에는 답변 지침을 바꿀 수 없습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return fail(BAD_BODY_MESSAGE, 400);
  const text = cleanInstructions(body.text);
  if (text === null) return fail(`지침은 ${CHAT_INSTRUCTIONS_MAX.toLocaleString('ko-KR')}자까지 적을 수 있습니다.`, 400);
  try {
    await saveChatInstructions(session.user.id, text);
    return NextResponse.json({ ok: true, data: { text } });
  } catch (err) {
    console.error('내 답변 지침 저장 오류:', (err as { code?: string })?.code ?? 'unknown');
    return fail('지금 지침을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
