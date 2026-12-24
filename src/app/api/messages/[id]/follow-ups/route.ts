import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { complete } from '@/lib/llm';
import { LlmApiError } from '@/lib/llm/errors';
import { getAllowedModelIds } from '@/lib/model-policy';
import { checkTokenLimit, limitMessage } from '@/lib/usage-limit';
import { buildUsageDetails, writeUsageLog } from '@/lib/assistant/persist';
import { suggestForMessage, type FollowUpMessageDeps } from '@/lib/follow-up-message';
import { FOLLOW_UP_FAILED_MESSAGE } from '@/lib/follow-up-spec';
import { questionText } from '@/lib/assistant/answer-revise-spec';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

/** 실제 DB·모델을 쓰는 의존 — 규칙은 `suggestForMessage`가 갖는다 */
function followUpDeps(): FollowUpMessageDeps {
  return {
    async loadMessage(id) {
      const { data, error } = await supabaseAdmin.from('messages').select('id, role, conversation_id, content, created_at, source_references').eq('id', id).maybeSingle();
      if (error) throw new Error(`messages: ${error.message}`);
      return data as Awaited<ReturnType<FollowUpMessageDeps['loadMessage']>>;
    },
    async loadConversation(conversationId, userId) {
      const { data, error } = await supabaseAdmin.from('conversations').select('id, agent_id, department_id').eq('id', conversationId).eq('user_id', userId).maybeSingle();
      if (error) throw new Error(`conversations: ${error.message}`);
      return data as Awaited<ReturnType<FollowUpMessageDeps['loadConversation']>>;
    },
    async loadQuestion(conversationId, atOrBefore) {
      // 한 턴의 두 행은 한 번에 들어가 시각이 같다 — 같거나 앞선 사용자 메시지 중 가장 늦은 것
      const { data, error } = await supabaseAdmin
        .from('messages')
        .select('content, created_at')
        .eq('conversation_id', conversationId)
        .eq('role', 'user')
        .lte('created_at', atOrBefore)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`messages: ${error.message}`);
      const content = (data as { content?: unknown } | null)?.content;
      // 첨부 표시 줄(`[첨부 파일: …]`)은 떼고 — 근거로 고쳐 쓰기와 같은 다듬기. 첨부만 보낸 질문은 빈 글(→ 400)
      return typeof content === 'string' ? questionText(content) : null;
    },
    async checkLimit(departmentId, userId) {
      const status = await checkTokenLimit(departmentId, userId);
      return status.allowed ? { allowed: true } : { allowed: false, message: limitMessage(status) };
    },
    allowedModels: (organizationId) => getAllowedModelIds(organizationId),
    complete,
    logUsage: (usage, row) => writeUsageLog({
      departmentId: row.departmentId, userId: row.userId, action: 'follow_up_suggest', resourceType: 'agent', resourceId: row.agentId,
      details: buildUsageDetails(usage, { agent_id: row.agentId, conversation_id: row.conversationId, message_id: row.messageId }),
    }),
  };
}

/**
 * 이어 물을 질문 보기(2026-12-24, A2) — 대화 화면의 마지막 답 아래 단추. 대화 주인만.
 * 답과 바로 앞 질문을 DB에서 읽어 작은 호출 한 번으로 질문 2~3개를 받는다(저장하지 않음). 사용 기록 `follow_up_suggest`
 */
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return jsonError('인증이 필요합니다.', 401);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  try {
    const result = await suggestForMessage({ userId: actor.userId, departmentId: actor.departmentId, organizationId: actor.organizationId }, params.id, followUpDeps());
    if (!result.ok) return jsonError(result.message, result.status);
    return NextResponse.json({ ok: true, data: { questions: result.questions } });
  } catch (error) {
    // 모델 쪽 실패는 502, 그 밖(읽기 실패 등)은 503 — 어느 쪽이든 원문은 싣지 않는다
    console.error('[messages/follow-ups]', error instanceof LlmApiError ? `llm ${error.status}` : error);
    return jsonError(FOLLOW_UP_FAILED_MESSAGE, error instanceof LlmApiError ? 502 : 503);
  }
}
