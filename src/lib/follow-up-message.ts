/**
 * 대화 화면의 '이어 물을 질문 보기'(2026-12-24, A2) — 저장된 답 하나에 이어 물을 질문을 받는다.
 *
 * 대화 주인만. 답과 그 바로 앞 질문은 DB에서 읽는다(화면에서 글을 받지 않는다). 한도를 먼저 보고,
 * 기관이 허용한 모델 중 가장 싼 것으로 작은 호출 한 번, 사용 기록 `follow_up_suggest`. 제안은 저장하지 않는다.
 * 바깥(DB·모델)은 주입받는다 — 읽기·모델 실패는 던지고 라우트가 실패로 답한다.
 */
import type { LlmCompletion, LlmRequest, LlmUsage } from '@/lib/llm/types';
import { cheapestModel, suggestFollowUps } from '@/lib/follow-ups';

export { FOLLOW_UP_EMPTY_MESSAGE } from '@/lib/follow-up-spec';

export interface FollowUpMessageDeps {
  loadMessage(id: string): Promise<{ id: string; role: string; conversation_id: string; content: string | null; created_at: string; source_references: unknown } | null>;
  /** 요청자의 대화일 때만 */
  loadConversation(conversationId: string, userId: string): Promise<{ id: string; agent_id: string | null; department_id: string | null } | null>;
  /** 그 답과 같거나 앞선 사용자 메시지 중 가장 늦은 것의 글 */
  loadQuestion(conversationId: string, atOrBefore: string): Promise<string | null>;
  checkLimit(departmentId: string, userId: string): Promise<{ allowed: true } | { allowed: false; message: string }>;
  allowedModels(organizationId: string): Promise<string[]>;
  complete(req: LlmRequest): Promise<LlmCompletion>;
  logUsage(usage: LlmUsage, row: { departmentId: string; userId: string; agentId: string | null; conversationId: string; messageId: string }): Promise<void>;
}

export type FollowUpMessageResult = { ok: true; questions: string[] } | { ok: false; status: number; message: string };

const NOT_FOUND = '답변을 찾을 수 없습니다.';

export async function suggestForMessage(
  actor: { userId: string; departmentId: string; organizationId: string },
  messageId: string,
  deps: FollowUpMessageDeps,
): Promise<FollowUpMessageResult> {
  const message = await deps.loadMessage(messageId);
  if (!message) return { ok: false, status: 404, message: NOT_FOUND };
  // 남의 대화의 답은 없는 답과 같게 답한다
  const conversation = await deps.loadConversation(message.conversation_id, actor.userId);
  if (!conversation) return { ok: false, status: 404, message: NOT_FOUND };

  if (message.role !== 'assistant') return { ok: false, status: 400, message: '답변에만 이어 물을 질문을 만들 수 있습니다.' };
  const refs = message.source_references && typeof message.source_references === 'object' ? (message.source_references as Record<string, unknown>) : {};
  if (refs.app_steps !== undefined || refs.app_inputs !== undefined) return { ok: false, status: 400, message: '입력형 앱 결과에는 이어 물을 질문을 만들지 않습니다.' };
  const answer = typeof message.content === 'string' ? message.content.trim() : '';
  if (!answer) return { ok: false, status: 400, message: '내용이 없는 답변입니다.' };
  const question = ((await deps.loadQuestion(conversation.id, message.created_at)) ?? '').trim();
  if (!question) return { ok: false, status: 400, message: '이 답변의 질문을 찾지 못했습니다.' };

  const departmentId = conversation.department_id ?? actor.departmentId;
  const limit = await deps.checkLimit(departmentId, actor.userId);
  if (!limit.allowed) return { ok: false, status: 429, message: limit.message };

  const model = cheapestModel(await deps.allowedModels(actor.organizationId));
  const out = await suggestFollowUps({ question, answer, model }, deps.complete);
  // 읽을 질문이 없어도 쓴 토큰은 기록한다
  if (out.usage) {
    await deps.logUsage(out.usage, { departmentId, userId: actor.userId, agentId: conversation.agent_id, conversationId: conversation.id, messageId });
  }
  return { ok: true, questions: out.questions };
}
