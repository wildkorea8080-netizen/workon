// tests/batch-0366.test.ts
// 긴 답 이어 쓰기(2026-11-30) — 답이 출력 상한(4,096토큰)에 걸려 끊기면 대화 턴은 이어 쓰게 하고, 다 써도 끊겼으면 밝힌다
import { readFileSync } from 'fs';
import { afterEach, describe, expect, it } from 'vitest';
import { setLlmAdapterForTests } from '@/lib/llm';
import type { LlmAdapter, LlmRequest, LlmStreamEvent } from '@/lib/llm/types';
import {
  ANSWER_CUT_NOTICE, CONTINUE_ANSWER_NOTICE, LENGTH_CONTINUE_WINDOW_MS, MAX_LENGTH_CONTINUES, runToolLoop,
} from '@/lib/assistant/stream';
import type { TurnContext } from '@/lib/capabilities/types';
import type { TurnEvent } from '@/lib/assistant/types';

function scripted(rounds: LlmStreamEvent[][]): LlmAdapter & { requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  let i = 0;
  return {
    requests,
    async *stream(req) {
      requests.push(JSON.parse(JSON.stringify(req)));
      const events = rounds[Math.min(i, rounds.length - 1)];
      i += 1;
      for (const e of events) yield e;
    },
    async complete() { throw new Error('쓰지 않음'); },
  };
}
const done = (stopReason: string, output = 5): LlmStreamEvent => ({
  type: 'done', stopReason, usage: { model: 'X', input_tokens: 10, output_tokens: output },
});
const ctx: TurnContext = {
  organizationId: 'o', departmentId: 'd', userId: 'u', agentId: 'a', agentVersion: 1, capabilities: {}, message: 'q', conversationId: 'c', attachments: [], preflight: {}, skipDocuments: false,
};

async function run(adapter: LlmAdapter, lengthContinue?: { max: number; until: number; now?: () => number }) {
  setLlmAdapterForTests(adapter);
  const events: TurnEvent[] = [];
  const result = await runToolLoop(
    { modelId: 'claude-haiku-4-5', systemPrompt: 'S', messages: [{ role: 'user', content: 'q' }], tools: [], owners: new Map(), ctx, maxRounds: 4, ...(lengthContinue ? { lengthContinue } : {}) },
    (e) => events.push(e),
  );
  return { result, events };
}

afterEach(() => setLlmAdapterForTests(null));

describe('긴 답 이어 쓰기', () => {
  it('끊긴 답을 이어 써 한 답으로 잇는다', async () => {
    const adapter = scripted([
      [{ type: 'text', text: '1. 추진 배경 …' }, done('max_tokens', 4096)],
      [{ type: 'text', text: ' 2. 세부 계획' }, done('end_turn', 300)],
    ]);
    const { result } = await run(adapter, { max: 2, until: Number.MAX_SAFE_INTEGER });
    expect(adapter.requests).toHaveLength(2);
    expect(result.text).toBe('1. 추진 배경 … 2. 세부 계획');
    // 앞 답을 이력에 두고 새 사용자 메시지로 이어 쓰기를 청한다
    expect(adapter.requests[1].messages.slice(-2)).toEqual([
      { role: 'assistant', content: [{ type: 'text', text: '1. 추진 배경 …' }] },
      { role: 'user', content: CONTINUE_ANSWER_NOTICE },
    ]);
    expect(result.usage.output_tokens).toBe(4396);
  });

  it('정한 횟수까지만 잇고, 그래도 끊겼으면 끊겼다고 밝힌다', async () => {
    const adapter = scripted([[{ type: 'text', text: '가' }, done('max_tokens')]]);
    const { result, events } = await run(adapter, { max: 2, until: Number.MAX_SAFE_INTEGER });
    expect(adapter.requests).toHaveLength(3);
    expect(result.text).toBe(`가가가\n\n${ANSWER_CUT_NOTICE}`);
    expect(events.at(-1)).toEqual({ event: 'delta', data: { text: `\n\n${ANSWER_CUT_NOTICE}` } });
  });

  it('시간이 지났으면 이어 쓰지 않고 밝힌다', async () => {
    const adapter = scripted([[{ type: 'text', text: '가' }, done('max_tokens')]]);
    const { result } = await run(adapter, { max: 2, until: 100, now: () => 200 });
    expect(adapter.requests).toHaveLength(1);
    expect(result.text).toBe(`가\n\n${ANSWER_CUT_NOTICE}`);
  });

  it('이어 쓰기를 받지 않는 루프(입력형 앱)는 예전처럼 그대로', async () => {
    const adapter = scripted([[{ type: 'text', text: '가' }, done('max_tokens')]]);
    const { result } = await run(adapter);
    expect(adapter.requests).toHaveLength(1);
    expect(result.text).toBe('가');
  });

  it('끝까지 쓴 답은 건드리지 않는다', async () => {
    const plain = scripted([[{ type: 'text', text: '답' }, done('end_turn')]]);
    expect((await run(plain, { max: 2, until: Number.MAX_SAFE_INTEGER })).result.text).toBe('답');
    expect(plain.requests).toHaveLength(1);
  });

  it('상한은 두 번·150초', () => {
    expect(MAX_LENGTH_CONTINUES).toBe(2);
    expect(LENGTH_CONTINUE_WINDOW_MS).toBeLessThan(300_000);
  });
});

describe('대화 실행기', () => {
  const src = readFileSync('src/lib/assistant/stream.ts', 'utf8');
  it('입력형 앱이 아닌 턴에만 이어 쓰기를 준다', () => {
    expect(src).toMatch(/\.\.\.\(!turn\.appSteps\?\.length \? \{ lengthContinue: \{ max: MAX_LENGTH_CONTINUES, until: now\(\) \+ LENGTH_CONTINUE_WINDOW_MS, now \} \} : \{\}\)/);
  });
});
