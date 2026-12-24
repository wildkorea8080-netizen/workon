import { NextResponse, type NextRequest } from 'next/server';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { NO_STORE, staffAccessOr, staffError } from '@/lib/staff-ask/http';
import { handoffDeps, submitHandoff } from '@/lib/staff-ask/handoff';
import { HANDOFF_MESSAGES } from '@/lib/staff-ask/handoff-spec';
import { logSystem } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/**
 * 직원 바로 묻기 — 근거를 못 찾은 질문을 담당자에게 남기기(2026-12-24, 0145). **로그인 없이 열린다.**
 * 자격은 질문과 같다(머리글 열쇠·켜짐·기관 상태·접속 허용 IP). 직원이 '남기기'를 눌렀을 때만 불리고,
 * 실제 답 하나에 한 번(`logId` = 그 답의 `done.handoffId`)·기관 하루 50건·쌓인 것 500건, 주민등록번호·카드번호 꼴은 받지 않는다.
 * POST `{ logId, question, name?, contact? }`
 */
export async function POST(request: NextRequest) {
  const access = await staffAccessOr(request);
  if (access instanceof Response) return access;
  const body = await readJsonObject(request);
  if (!body) return staffError(BAD_BODY_MESSAGE, 400);
  try {
    const r = await submitHandoff(access.org.id, body, handoffDeps());
    if (!r.ok) return staffError(r.message, r.status);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    await logSystem({ level: 'warning', category: 'api', message: '직원이 남긴 질문을 저장하지 못했습니다', details: { code: (err as { code?: string })?.code ?? 'error' } });
    return staffError(HANDOFF_MESSAGES.failed, 503);
  }
}
