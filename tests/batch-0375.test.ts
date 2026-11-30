// tests/batch-0375.test.ts
// 앞 대화를 덜어 내고 답했으면 밝히기(2026-12-01) — 글자 수 예산(2026-11-30)에 걸려 AI가 보지 않은 앞 메시지 수를 답에 남긴다
import { readFileSync } from 'fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const result = { data: [] as unknown[], error: null as unknown };
vi.mock('@/lib/supabaseAdmin', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['from', 'select', 'eq', 'order']) chain[k] = () => chain;
  chain.limit = async () => result;
  return { supabaseAdmin: chain };
});

import { loadHistory, loadHistoryInfo } from '@/lib/assistant/history';
import { HISTORY_CHAR_BUDGET, historyDroppedNote, readHistoryDropped } from '@/lib/chat-limits';
import { buildMessageRows } from '@/lib/assistant/persist';

const T = '2026-12-01T00:00:00Z';
beforeEach(() => { result.data = []; result.error = null; });

describe('loadHistoryInfo', () => {
  it('예산에 걸려 덜어 낸 수를 함께 돌려준다', async () => {
    result.data = [
      { role: 'assistant', content: '최근 답', created_at: T }, { role: 'user', content: '최근 질문', created_at: T },
      { role: 'assistant', content: '옛 답', created_at: T }, { role: 'user', content: '가'.repeat(HISTORY_CHAR_BUDGET), created_at: T },
    ];
    const info = await loadHistoryInfo('c1');
    expect(info.dropped).toBe(2);
    expect(info.messages).toEqual([{ role: 'user', content: '최근 질문' }, { role: 'assistant', content: '최근 답' }]);
    expect(await loadHistory('c1')).toEqual(info.messages);
  });
  it('예산 안이면 0', async () => {
    result.data = [{ role: 'assistant', content: '답', created_at: T }, { role: 'user', content: '질문', created_at: T }];
    expect((await loadHistoryInfo('c1')).dropped).toBe(0);
  });
});

describe('저장·안내', () => {
  it('있을 때만 답변 행에 남기고, 두 행의 칸 집합은 같다', () => {
    const base = { conversationId: 'c', userId: 'u', userContent: 'q', assistantText: 'a', chunks: [], links: [], files: [], attachments: [], agentVersion: 1, documentsSkipped: false };
    const rows = buildMessageRows({ ...base, historyDropped: 4 });
    expect((rows[1].source_references as Record<string, unknown>).history_dropped).toBe(4);
    expect(Object.keys(rows[0]).sort()).toEqual(Object.keys(rows[1]).sort());
    expect('history_dropped' in (buildMessageRows(base)[1].source_references as Record<string, unknown>)).toBe(false);
  });
  it('안내 문구와 값 읽기', () => {
    expect(historyDroppedNote(12)).toBe('앞 대화가 길어 오래된 메시지 12개는 AI가 보지 않고 답했습니다 — 처음 내용이 필요하면 새 대화에서 다시 물어 주세요.');
    expect(readHistoryDropped(3)).toBe(3);
    for (const v of [0, -1, 1.5, '3', null, undefined]) expect(readHistoryDropped(v)).toBeUndefined();
  });
});

describe('잇기', () => {
  it('대화 준비 → 실행기(저장·done) → 화면(방금 받은 답·지난 대화) → 말풍선', () => {
    const prepare = readFileSync('src/lib/assistant/prepare.ts', 'utf8');
    const stream = readFileSync('src/lib/assistant/stream.ts', 'utf8');
    const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
    const bubble = readFileSync('src/components/chat/MessageBubble.tsx', 'utf8');
    expect(prepare).toContain('...(historyDropped > 0 ? { historyDropped } : {}),');
    expect(stream).toContain('historyDropped: turn.historyDropped,');
    expect(stream).toContain('...(turn.historyDropped ? { history_dropped: turn.historyDropped } : {})');
    expect(chat).toContain('const dropped = readHistoryDropped(payload.history_dropped);');
    expect(chat).toContain("historyDropped: m.role === 'assistant' ? readHistoryDropped(m.source_references?.history_dropped) : undefined,");
    expect(bubble).toContain('{historyDroppedNote(historyDropped)}');
  });
});
