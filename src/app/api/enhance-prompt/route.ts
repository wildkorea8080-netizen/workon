import { NextRequest, NextResponse } from 'next/server';
import { BAD_BODY_MESSAGE, readJsonObject } from '@/lib/request-body';
import { getServerAuthSession } from '@/lib/auth';
import { complete } from '@/lib/llm';
import { getActorScope } from '@/lib/actor-scope';
import { checkTokenLimit, limitMessage } from '@/lib/usage-limit';
import { resolveModelForDepartment } from '@/lib/model-policy';
import { buildUsageDetails, writeUsageLog } from '@/lib/assistant/persist';


/** 다듬은 글이 출력 상한에 닿아 잘렸을 때 */
const ENHANCE_CUT_MESSAGE = '다듬은 글이 길어 끝이 잘렸습니다. 초안을 조금 줄여 다시 다듬어 주세요.';
export async function POST(request: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json(
        { ok: false, error: { message: '인증이 필요합니다.' } },
        { status: 401 }
      );
    }

    // 요술봉도 토큰을 쓴다. 예전에는 한도도 기록도 없어 예산 판정에서 빠졌다.
    const actor = await getActorScope(session);
    if (!actor) {
      return NextResponse.json({ ok: false, error: { message: '소속 부서가 지정되지 않았습니다.' } }, { status: 403 });
    }
    const limitStatus = await checkTokenLimit(actor.departmentId, actor.userId);
    if (!limitStatus.allowed) {
      return NextResponse.json({ ok: false, error: { message: limitMessage(limitStatus) } }, { status: 429 });
    }

    const body = await readJsonObject(request);
    if (!body) return NextResponse.json({ ok: false, error: { message: BAD_BODY_MESSAGE } }, { status: 400 });
    const { prompt, type } = body;

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
      return NextResponse.json(
        { ok: false, error: { message: '프롬프트를 입력해주세요.' } },
        { status: 400 }
      );
    }

    if (type !== 'agent' && type !== 'chat') {
      return NextResponse.json(
        { ok: false, error: { message: 'type은 "agent" 또는 "chat"이어야 합니다.' } },
        { status: 400 }
      );
    }

    const userMessage =
      type === 'agent'
        ? `다음은 AI 비서의 역할 설명 초안입니다.
이것을 더 전문적이고 효과적인 시스템 프롬프트로 확장해줘.
- 한국어로 작성
- 3~5문장 분량
- 구체적인 행동 지침 포함
- 출력 형식 지침 포함
- 원래 의도 유지

초안: ${prompt.trim()}

시스템 프롬프트만 출력하고 다른 설명은 하지마.`
        : `다음 질문을 AI가 더 정확하게 이해할 수 있도록
구체적이고 명확하게 다듬어줘.
한국어로, 원래 의도 유지.
개선된 질문만 출력:

원본: ${prompt.trim()}`;

    const result = await complete({
      model: await resolveModelForDepartment(actor.departmentId),
      maxTokens: 1024,
      messages: [{ role: 'user', content: userMessage }],
    });

    await writeUsageLog({
      departmentId: actor.departmentId,
      userId: actor.userId,
      action: 'prompt_enhance',
      resourceType: 'prompt',
      resourceId: null,
      details: buildUsageDetails(result.usage, { type }),
    });

    // 출력 상한에 닿아 잘린 글은 돌려주지 않는다(2026-12-14) — 그대로 받으면 끝이 잘린 지시문이 비서에 저장된다
    if (result.stopReason === 'max_tokens') {
      return NextResponse.json(
        { ok: false, error: { message: ENHANCE_CUT_MESSAGE } },
        { status: 422 }
      );
    }

    return NextResponse.json({ ok: true, data: { enhancedPrompt: result.text.trim() } });
  } catch (error) {
    console.error('[enhance-prompt] 오류:', error);
    return NextResponse.json(
      { ok: false, error: { message: '프롬프트 개선에 실패했습니다.' } },
      { status: 500 }
    );
  }
}
