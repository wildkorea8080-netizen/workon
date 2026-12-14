/**
 * 2026-12-14 — 생각부터 하는 모델(Opus 5·Sonnet 5)과 Sonnet 5 단가.
 *
 * 실제 API로 잰 것: claude-opus-5에 출력 상한 60으로 제목을 청하면 60토큰을 모두 생각에 써 글이 비었고,
 * claude-sonnet-5도 상한 20에서 같았다. 이 코드의 출력 상한(제목 40·분류 60·태그 200·계획 400·중간 단계 3,200)은
 * 모두 생각하지 않는 모델 기준이라, 두 모델을 쓰는 비서는 제목이 비고 분류·중간 단계가 멈출 수 있었다.
 * 어댑터가 두 모델의 생각을 끈다. Sonnet 5 공식 단가는 $2 / $10이다(레지스트리는 3 / 15였다).
 */
import { afterEach, describe, it, expect } from 'vitest';
import { toAnthropicBody, THINKING_OFF_TOOL_NOTE } from '@/lib/llm/anthropic';
import { MODELS, estimateCostUsd } from '@/lib/models';
import { setLlmAdapterForTests } from '@/lib/llm';
import type { LlmAdapter, LlmStreamEvent } from '@/lib/llm/types';
import { runToolLoop } from '@/lib/assistant/stream';
import { appWebSearchRunner } from '@/lib/apps/app-web-lookup';
import type { TurnContext } from '@/lib/capabilities/types';
import type { TurnEvent } from '@/lib/assistant/types';

const q = [{ role: 'user' as const, content: '질문' }];
const tool = { name: 'law_search', description: '법령 찾기', inputSchema: { type: 'object', properties: {} } };

describe('생각부터 하는 모델은 생각을 끈다', () => {
  it('Opus 5·Sonnet 5만 표시되어 있다', () => {
    const flagged = Object.values(MODELS).filter((m) => m.thinksByDefault).map((m) => m.id).sort();
    expect(flagged).toEqual(['claude-opus-5', 'claude-sonnet-5']);
  });

  it('표시된 모델은 thinking disabled, 아닌 모델은 thinking 칸이 없다', () => {
    for (const model of ['claude-opus-5', 'claude-sonnet-5']) {
      expect(toAnthropicBody({ model, maxTokens: 40, messages: q }, false).thinking).toEqual({ type: 'disabled' });
    }
    for (const model of ['claude-sonnet-4-6', 'claude-haiku-4-5', 'unknown-model']) {
      expect(toAnthropicBody({ model, maxTokens: 40, messages: q }, false)).not.toHaveProperty('thinking');
    }
  });

  it('effort를 보내지 않는다 — Opus 5는 생각 끄기를 effort high 이하에서만 받고 기본이 high다', () => {
    const body = toAnthropicBody({ model: 'claude-opus-5', maxTokens: 40, messages: q }, true);
    expect(body).not.toHaveProperty('output_config');
  });

  it('도구가 있으면 시스템 끝에 도구 안내 한 줄, 없으면 시스템 그대로', () => {
    const withTools = toAnthropicBody({ model: 'claude-opus-5', maxTokens: 4096, system: '지시', messages: q, tools: [tool] }, true);
    expect(withTools.system).toBe(`지시\n\n${THINKING_OFF_TOOL_NOTE}`);
    const noSystem = toAnthropicBody({ model: 'claude-sonnet-5', maxTokens: 4096, messages: q, tools: [tool] }, true);
    expect(noSystem.system).toBe(THINKING_OFF_TOOL_NOTE);
    const webOnly = toAnthropicBody({ model: 'claude-opus-5', maxTokens: 4096, system: '지시', messages: q, serverTools: { webSearch: { maxUses: 3 } } }, true);
    expect(webOnly.tools).toHaveLength(1);
    expect(webOnly.system).toBe(`지시\n\n${THINKING_OFF_TOOL_NOTE}`);
    expect(toAnthropicBody({ model: 'claude-opus-5', maxTokens: 40, system: '지시', messages: q }, false).system).toBe('지시');
    expect(toAnthropicBody({ model: 'claude-sonnet-4-6', maxTokens: 4096, system: '지시', messages: q, tools: [tool] }, true).system).toBe('지시');
  });
});

describe('Sonnet 5 단가', () => {
  it('공식 가격표 $2 / $10', () => {
    expect(MODELS['claude-sonnet-5'].inputPerMTok).toBe(2);
    expect(MODELS['claude-sonnet-5'].outputPerMTok).toBe(10);
    expect(estimateCostUsd({ input_tokens: 1_000_000, output_tokens: 1_000_000 }, 'claude-sonnet-5')).toBe(12);
  });

  it('다른 모델 단가는 그대로', () => {
    expect([MODELS['claude-sonnet-4-6'].inputPerMTok, MODELS['claude-sonnet-4-6'].outputPerMTok]).toEqual([3, 15]);
    expect([MODELS['claude-opus-5'].inputPerMTok, MODELS['claude-opus-5'].outputPerMTok]).toEqual([5, 25]);
    expect([MODELS['claude-haiku-4-5'].inputPerMTok, MODELS['claude-haiku-4-5'].outputPerMTok]).toEqual([1, 5]);
  });
});

describe('서버 도구(웹 검색) 앞뒤 글 띄우기', () => {
  afterEach(() => setLlmAdapterForTests(null));
  const ctx: TurnContext = { organizationId: 'o', departmentId: 'd', userId: 'u', agentId: 'a', agentVersion: 1, capabilities: {}, message: 'q', conversationId: 'c', attachments: [], preflight: {}, skipDocuments: false };

  async function run(events: LlmStreamEvent[]) {
    const adapter: LlmAdapter = { async *stream() { for (const e of events) yield e; }, async complete() { throw new Error('쓰지 않음'); } };
    setLlmAdapterForTests(adapter);
    const sent: TurnEvent[] = [];
    const result = await runToolLoop(
      { modelId: 'claude-opus-5', systemPrompt: 'S', messages: [{ role: 'user', content: 'q' }], tools: [], owners: new Map(), ctx, maxRounds: 4, serverTools: { webSearch: { maxUses: 2 } } } as never,
      (e) => sent.push(e)
    );
    return { result, streamed: sent.filter((e) => e.event === 'delta').map((e) => (e.data as { text: string }).text).join('') };
  }
  const done = { type: 'done', stopReason: 'end_turn', usage: { model: 'claude-opus-5', input_tokens: 10, output_tokens: 5 } } as LlmStreamEvent;

  it('검색 앞 글과 뒤 글 사이에 문단, 인용으로 나뉜 뒤 글끼리는 붙인다', async () => {
    const { result, streamed } = await run([
      { type: 'text', text: '검색해 보겠습니다.' },
      { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'q' } },
      { type: 'server_tool_use', id: 's2', name: 'code_execution', input: {} },
      { type: 'text', text: '결과는 ' },
      { type: 'text', text: '10,320원입니다.' },
      done,
    ] as LlmStreamEvent[]);
    expect(result.text).toBe('검색해 보겠습니다.\n\n결과는 10,320원입니다.');
    expect(streamed).toBe(result.text);
  });

  it('검색 앞에 글이 없으면 띄우지 않는다', async () => {
    const { result } = await run([
      { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'q' } },
      { type: 'text', text: '10,320원입니다.' },
      done,
    ] as LlmStreamEvent[]);
    expect(result.text).toBe('10,320원입니다.');
  });
});

describe('앱 웹 검색 조회도 검색 앞뒤 글을 띄운다', () => {
  it('조회 결과 글이 한 문장처럼 붙지 않는다', async () => {
    const events = [
      { type: 'text', text: '검색해 보겠습니다.' },
      { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'q' } },
      { type: 'server_tool_result', toolUseId: 's1', name: 'web_search', ok: true, sources: [{ title: '정책브리핑', url: 'https://www.korea.kr/a' }] },
      { type: 'text', text: '- 2026년 최저임금 ' },
      { type: 'text', text: '10,320원' },
      { type: 'done', stopReason: 'end_turn', usage: { model: 'claude-sonnet-4-6', input_tokens: 1, output_tokens: 1 } },
    ] as LlmStreamEvent[];
    const stream = (() => (async function* () { for (const e of events) yield e; })()) as unknown as typeof import('@/lib/llm').streamChat;
    const ctx = { preflight: { web_search: true }, capabilities: { web_search: {} } };
    const result = await appWebSearchRunner({ ctx, model: 'claude-sonnet-4-6', usage: { model: 'm', input_tokens: 0, output_tokens: 0 }, stream } as never)('최저임금');
    expect(result.content).toBe('검색해 보겠습니다.\n\n- 2026년 최저임금 10,320원');
  });
});
