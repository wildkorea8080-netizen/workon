// src/lib/conversation-agent.ts
// 대화의 비서를 지금 쓸 수 있는가(2026-12-01, `agent-unusable.ts`) — 대화 준비(`prepareTurn`)와 같은 판정(`canUseAgent` — 지움·꺼짐·
// 기관·단계·공유)으로. 비서가 없으면 거짓, 읽지 못했거나 소속을 모르면 null(막지 않음 — 보낼 때 대화 준비가 다시 본다)
import type { Session } from 'next-auth';
import { loadAgentAccess } from '@/lib/agent-store';
import { getActorScope } from '@/lib/actor-scope';
import { canUseAgent } from '@/lib/agent-permissions';

export async function conversationAgentUsable(session: Session | null, agentId: unknown): Promise<boolean | null> {
  if (typeof agentId !== 'string' || !agentId) return false;
  try {
    const [agent, actor] = await Promise.all([loadAgentAccess(agentId), getActorScope(session)]);
    if (!agent) return false;
    if (!actor || !actor.organizationId) return null;
    return canUseAgent(agent, actor);
  } catch {
    return null;
  }
}
