// tests/batch-0376.test.ts
// 쓸 수 없는 비서의 대화(2026-12-01) — 열 때 알려 입력창을 막는다(보낸 뒤에야 404·403으로 거절되지 않게)
import { readFileSync } from 'fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { agent: null as unknown, agentError: null as unknown, actor: null as unknown, actorError: null as unknown, usable: true };
vi.mock('@/lib/agent-store', () => ({
  loadAgentAccess: async () => { if (state.agentError) throw state.agentError; return state.agent; },
}));
vi.mock('@/lib/actor-scope', () => ({
  getActorScope: async () => { if (state.actorError) throw state.actorError; return state.actor; },
}));
vi.mock('@/lib/agent-permissions', () => ({ canUseAgent: () => state.usable }));

import { conversationAgentUsable } from '@/lib/conversation-agent';
import { agentUnusable, AGENT_UNUSABLE_NOTE } from '@/lib/agent-unusable';

const session = { user: { id: 'u' } } as never;
beforeEach(() => {
  Object.assign(state, { agent: { id: 'a' }, agentError: null, actor: { organizationId: 'o' }, actorError: null, usable: true });
});

describe('conversationAgentUsable', () => {
  it('대화 준비와 같은 판정(canUseAgent)', async () => {
    expect(await conversationAgentUsable(session, 'a')).toBe(true);
    state.usable = false;
    expect(await conversationAgentUsable(session, 'a')).toBe(false);
  });
  it('비서가 없거나 대화에 비서가 없으면 거짓', async () => {
    state.agent = null;
    expect(await conversationAgentUsable(session, 'a')).toBe(false);
    expect(await conversationAgentUsable(session, null)).toBe(false);
  });
  it('못 읽었거나 소속을 모르면 null(막지 않음)', async () => {
    state.agentError = new Error('db');
    expect(await conversationAgentUsable(session, 'a')).toBeNull();
    state.agentError = null;
    state.actor = null;
    expect(await conversationAgentUsable(session, 'a')).toBeNull();
    state.actor = null; state.actorError = new Error('scope');
    expect(await conversationAgentUsable(session, 'a')).toBeNull();
  });
});

describe('화면', () => {
  it('거짓일 때만 막는다', () => {
    expect(agentUnusable(false)).toBe(true);
    for (const v of [true, null, undefined, 'false', 0]) expect(agentUnusable(v)).toBe(false);
    expect(AGENT_UNUSABLE_NOTE).toContain('이어 물을 수 없습니다');
  });
  it('대화 열기 응답에 싣고, 화면은 입력·보내기·다시 받기·고쳐 묻기·다시 보내기를 막는다', () => {
    const route = readFileSync('src/app/api/conversations/[id]/route.ts', 'utf8');
    expect(route).toContain('data: { ...conversation, feedback, agent_usable: agentUsable }');
    const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
    expect(chat).toContain('setAgentBlocked(agentUnusable(loaded.data.agent_usable));');
    expect(chat).toContain('if (agentBlocked) return;');
    expect(chat).toContain('disabled={agentBlocked}');
    expect(chat).toMatch(/questionTooLong \|\|\s*agentBlocked\s*\}/);
    expect(chat).toContain('disabled={isLoading || redoBusy || agentBlocked || !canRegenerate(messages[index - 1])}');
    expect(chat).toContain('disabled={isLoading || agentBlocked} onClick={() => void retryFailed(msg.id)}');
    expect(chat).toContain('onClick={onChangeAgent}');
  });
});
