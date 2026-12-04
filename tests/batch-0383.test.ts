// tests/batch-0383.test.ts
// 도구 앞뒤 글 띄우기(2026-12-04, 운영 핵심 흐름 점검에서 찾음) — 도구 앞 글 '…만들겠습니다!'와 도구 뒤 글 '완료되었습니다!'가
// 붙어 '만들겠습니다!완료되었습니다!'로 저장·복사됐다. 도구를 돈 뒤 이어지는 글 앞에만 문단을 띄운다
import { afterEach, describe, expect, it } from 'vitest';
import { setLlmAdapterForTests } from '@/lib/llm';
import type { LlmAdapter, LlmRequest, LlmStreamEvent } from '@/lib/llm/types';
import { runToolLoop, toolTextSeparator } from '@/lib/assistant/stream';
import type { Capability, TurnContext } from '@/lib/capabilities/types';
import type { TurnEvent } from '@/lib/assistant/types';

function scripted(rounds: LlmStreamEvent[][]): LlmAdapter {
  let i = 0;
  return {
    async *stream(_req: LlmRequest) {
      const events = rounds[Math.min(i, rounds.length - 1)];
      i += 1;
      for (const e of events) yield e;
    },
    async complete() { throw new Error('쓰지 않음'); },
  };
}
const done = (stopReason: string): LlmStreamEvent => ({ type: 'done', stopReason, usage: { model: 'X', input_tokens: 10, output_tokens: 5 } });
const ctx: TurnContext = { organizationId: 'o', departmentId: 'd', userId: 'u', agentId: 'a', agentVersion: 1, capabilities: {}, message: 'q', conversationId: 'c', attachments: [], preflight: {}, skipDocuments: false };
const owner: Capability = { id: 'public_data', label: '', description: '', isAvailable: () => true, execute: async () => ({ ok: true, text: '결과' }) };
const tools = [{ name: 'law_search', description: '', inputSchema: { type: 'object', properties: {} } }];

async function run(rounds: LlmStreamEvent[][], extra: Record<string, unknown> = {}) {
  setLlmAdapterForTests(scripted(rounds));
  const events: TurnEvent[] = [];
  const result = await runToolLoop(
    { modelId: 'claude-haiku-4-5', systemPrompt: 'S', messages: [{ role: 'user', content: 'q' }], tools, owners: new Map([['law_search', owner]]), ctx, maxRounds: 4, ...extra },
    (e) => events.push(e)
  );
  const streamed = events.filter((e) => e.event === 'delta').map((e) => (e.data as { text: string }).text).join('');
  return { result, streamed };
}

afterEach(() => setLlmAdapterForTests(null));

describe('띄우는 줄바꿈', () => {
  it('앞 글이 없거나 이미 문단이면 없음, 한 줄바꿈이면 하나 더, 아니면 문단', () => {
    expect(toolTextSeparator('')).toBe('');
    expect(toolTextSeparator('  ')).toBe('');
    expect(toolTextSeparator('만들겠습니다!')).toBe('\n\n');
    expect(toolTextSeparator('만들겠습니다!\n')).toBe('\n');
    expect(toolTextSeparator('만들겠습니다!\n\n')).toBe('');
  });
});

describe('도구 루프', () => {
  it('도구 앞뒤 글 사이에 문단을 띄운다 — 화면(delta)과 저장 글이 같다', async () => {
    const { result, streamed } = await run([
      [{ type: 'text', text: '엑셀 파일로 만들겠습니다!' }, { type: 'tool_use', id: 't1', name: 'law_search', input: {} }, done('tool_use')],
      [{ type: 'text', text: '완료' }, { type: 'text', text: '되었습니다!' }, done('end_turn')],
    ]);
    expect(result.text).toBe('엑셀 파일로 만들겠습니다!\n\n완료되었습니다!');
    expect(streamed).toBe(result.text);
  });
  it('도구 앞에 글이 없으면 띄우지 않는다', async () => {
    const { result } = await run([
      [{ type: 'tool_use', id: 't1', name: 'law_search', input: {} }, done('tool_use')],
      [{ type: 'text', text: '답' }, done('end_turn')],
    ]);
    expect(result.text).toBe('답');
  });
  it('도구가 없으면 그대로', async () => {
    const { result } = await run([[{ type: 'text', text: '가' }, { type: 'text', text: '나' }, done('end_turn')]]);
    expect(result.text).toBe('가나');
  });
  it('끊긴 답 이어 쓰기는 띄우지 않는다(글자 다음부터 이어 붙임)', async () => {
    const { result } = await run(
      [
        [{ type: 'text', text: '앞부분이 끊' }, done('max_tokens')],
        [{ type: 'text', text: '겼다' }, done('end_turn')],
      ],
      { lengthContinue: { max: 2, until: Date.now() + 60_000 } }
    );
    expect(result.text).toBe('앞부분이 끊겼다');
  });
});
