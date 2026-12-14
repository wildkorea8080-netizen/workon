/**
 * 2026-12-14 — 출력 상한에 닿아 잘린 글을 다 된 글처럼 쓰지 않기.
 *
 * `complete()`가 업체의 멈춘 까닭(stop_reason)을 버려, 잘린 글이 그대로 '근거로 고쳐 쓴 답'으로 저장되고
 * 다듬은 지시문으로 비서에 들어갈 수 있었다. 시민 상담 답(스트리밍)도 끊긴 문장으로 끝났고,
 * 앱 조사 계획·더 찾기는 끊긴 마지막 줄을 조회어로 썼다.
 */
import { readFileSync } from 'fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anthropicAdapter } from '@/lib/llm/anthropic';
import type { RetrievedChunk } from '@/lib/db';
import type { ActorScope } from '@/lib/agent-permissions';
import { reviseAnswer, type ReviseAgent, type ReviseDeps } from '@/lib/assistant/answer-revise';
import { ANSWER_CUT_NOTICE } from '@/lib/assistant/types';
import { ANSWER_CUT_NOTICE as STREAM_CUT_NOTICE } from '@/lib/assistant/stream';
import { askPublic, type PublicAskDeps, type PublicAskEvent } from '@/lib/public-ask/service';
import { PUBLIC_ASK_CUT_NOTICE } from '@/lib/public-ask/spec';
import { dropCutLine, refineQueryLines, researchPlanLines } from '@/lib/apps/definition';

describe('complete()가 멈춘 까닭을 돌려준다', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: Record<string, unknown>) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));

  it('max_tokens·end_turn을 그대로, 없으면 null', async () => {
    const req = { model: 'claude-sonnet-4-6', maxTokens: 40, messages: [{ role: 'user' as const, content: '질문' }] };
    vi.stubGlobal('fetch', reply({ content: [{ type: 'text', text: '잘린 글' }], usage: { input_tokens: 1, output_tokens: 40 }, stop_reason: 'max_tokens' }));
    expect((await anthropicAdapter.complete(req)).stopReason).toBe('max_tokens');
    vi.stubGlobal('fetch', reply({ content: [{ type: 'text', text: '글' }], usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn' }));
    expect((await anthropicAdapter.complete(req)).stopReason).toBe('end_turn');
    vi.stubGlobal('fetch', reply({ content: [{ type: 'text', text: '글' }], usage: { input_tokens: 1, output_tokens: 1 } }));
    expect((await anthropicAdapter.complete(req)).stopReason).toBeNull();
  });

  it('끊긴 답 안내는 한 곳(types.ts)에 있고 대화 실행기도 같은 글', () => {
    expect(STREAM_CUT_NOTICE).toBe(ANSWER_CUT_NOTICE);
  });
});

describe('근거로 고쳐 쓴 답이 잘리면 끊겼다고 단다', () => {
  const chunk = (over: Partial<RetrievedChunk> = {}): RetrievedChunk => ({ documentId: 'd1', documentTitle: '예산서', chunkIndex: 0, n: 1, text: '단가 33,333원', similarity: 0.9, ...over });
  const actor: ActorScope = { userId: 'u1', isAdmin: false, departmentId: 'dep1', organizationId: 'org1', visibleDepartmentIds: ['dep1'], managedDepartmentIds: [], managesWholeOrganization: false };
  const agent: ReviseAgent = {
    id: 'ag1', tier: 'official', department_id: 'dep1', organization_id: 'org1', visibility: 'organization', owner_id: null, created_by: null,
    is_active: true, is_published: true, deleted_at: null, approval_status: null, version: 3, approval_version: null,
    system_prompt: '예산 비서', model_id: 'claude-sonnet-4-6', capabilities: { doc_search: {} }, agent_type: 'chat',
  };
  const deps = (stopReason: string | null): ReviseDeps => ({
    loadMessage: vi.fn(async (id: string) => ({ id, role: 'assistant', conversation_id: 'c1', content: '총액은 98,765천원입니다[1].', created_at: '2026-11-08T01:00:00Z', source_references: { chunks: [chunk()], links: [], files: [], number_check: { unverified: ['98,765'] } } })),
    loadConversation: vi.fn(async () => ({ id: 'c1', agent_id: 'ag1', department_id: 'dep1' })),
    loadQuestion: vi.fn(async () => ({ content: '총액은?', source_references: {} })),
    writeRefs: vi.fn(async () => true),
    checkLimit: vi.fn(async () => ({ allowed: true as const })),
    loadAgent: vi.fn(async () => agent),
    resolveModel: vi.fn(async () => 'claude-sonnet-4-6'),
    prepare: vi.fn(async () => ({ chunks: [chunk()], systemAddendum: '참고 자료:\n[1] 예산서\n단가 33,333원' })),
    search: vi.fn(async () => []),
    complete: vi.fn(async () => ({ text: '총액은 98,765천원이며 세부', usage: { model: 'claude-sonnet-4-6', input_tokens: 100, output_tokens: 4096 }, stopReason })),
    logUsage: vi.fn(async () => {}),
    logFailure: vi.fn(async () => {}),
    now: () => Date.parse('2026-11-08T02:00:00Z'),
  });
  const ID = '11111111-1111-4111-8111-111111111111';

  it('max_tokens면 끝에 안내, 아니면 그대로', async () => {
    const cut = await reviseAnswer(actor, ID, deps('max_tokens'));
    if (!cut.ok) throw new Error('거절');
    expect(cut.revision.text).toBe(`총액은 98,765천원이며 세부\n\n${ANSWER_CUT_NOTICE}`);
    const whole = await reviseAnswer(actor, ID, deps('end_turn'));
    if (!whole.ok) throw new Error('거절');
    expect(whole.revision.text).toBe('총액은 98,765천원이며 세부');
  });
});

describe('다듬은 지시문이 잘리면 돌려주지 않는다', () => {
  it('max_tokens면 422와 안내 — 사용 기록은 그 전에 남긴다', () => {
    const src = readFileSync('src/app/api/enhance-prompt/route.ts', 'utf8');
    const log = src.indexOf('writeUsageLog(');
    const guard = src.indexOf("result.stopReason === 'max_tokens'");
    expect(log).toBeGreaterThan(0);
    expect(guard).toBeGreaterThan(log);
    expect(src.slice(guard, guard + 300)).toContain('status: 422');
  });
});

describe('시민 상담 답이 끊기면 끊겼다고 밝힌다', () => {
  function deps(stopReason: string, finished: Record<string, unknown>[]): PublicAskDeps {
    return {
      loadOrg: async () => ({ id: 'o1', name: '시험공단', status: 'active', logo_url: null, theme_color: null }),
      loadSettings: async () => ({ enabled: true, agent_id: 'a1', notice: '', faq: [], contacts: [], allowed_origins: [], ip_daily_cap: 20, org_daily_cap: 500 }),
      loadAgent: async () => ({ id: 'a1', organization_id: 'o1', department_id: 'd1', tier: 'public', deleted_at: null, is_active: true, model_id: null, system_prompt: '시민 상담 비서' }),
      orgBudgetExhausted: async () => false,
      claim: async () => ({ status: 'ok', id: 'log1' }),
      passesFilter: async () => true,
      prepare: async () => ({ chunks: [{ documentId: 'doc1', documentTitle: '안내', chunkIndex: 0, n: 1, text: '접수 안내', similarity: 0.9, page: 1 }], systemAddendum: '참고 자료: [1] 접수 안내' }),
      resolveModel: async () => 'claude-sonnet-4-6',
      async *stream() {
        yield { type: 'text', text: '접수 방법은 다음과 같습니다. 첫째' };
        yield { type: 'done', usage: { model: 'claude-sonnet-4-6', input_tokens: 10, output_tokens: 1200 }, stopReason };
      },
      finishLog: async (_id: string, patch: Record<string, unknown>) => { finished.push(patch); },
      logUsage: async () => {},
      now: () => Date.parse('2026-12-14T03:00:00Z'),
    } as unknown as PublicAskDeps;
  }
  async function run(stopReason: string) {
    const finished: Record<string, unknown>[] = [];
    const r = await askPublic({ slug: 'test', question: '접수 방법은?', ip: '203.0.113.5' }, deps(stopReason, finished));
    if (!r.ok) throw new Error('거절');
    const events: PublicAskEvent[] = [];
    for await (const e of r.events) events.push(e);
    const text = events.filter((e) => e.type === 'delta').map((e) => (e as { text: string }).text).join('');
    return { text, stored: finished.at(-1)?.answer };
  }

  it('max_tokens면 화면 글과 기록에 안내, 아니면 그대로', async () => {
    const cut = await run('max_tokens');
    expect(cut.text).toBe(`접수 방법은 다음과 같습니다. 첫째\n\n${PUBLIC_ASK_CUT_NOTICE}`);
    expect(cut.stored).toBe(cut.text);
    const whole = await run('end_turn');
    expect(whole.text).toBe('접수 방법은 다음과 같습니다. 첫째');
  });
});

describe('앱 조사 계획·더 찾기는 끊긴 마지막 줄을 조회어로 쓰지 않는다', () => {
  it('dropCutLine — 끊겼을 때만 마지막 줄을 버린다', () => {
    expect(dropCutLine('law_search: 지방계약법\ng2b_search_bids: 청소 용', 'max_tokens')).toBe('law_search: 지방계약법');
    expect(dropCutLine('law_search: 지방계약', 'max_tokens')).toBe('');
    expect(dropCutLine('law_search: 지방계약법\n', 'max_tokens')).toBe('');
    expect(dropCutLine('a\nb', 'end_turn')).toBe('a\nb');
    expect(dropCutLine('a\nb', undefined)).toBe('a\nb');
  });

  it('조사 계획·더 찾기 줄 읽기와 함께', () => {
    const text = 'law_search: 지방계약법\ng2b_search_bids: 청소 용';
    expect(researchPlanLines(dropCutLine(text, 'max_tokens'), ['law_search', 'g2b_search_bids'], [], 3)).toEqual([{ tool: 'law_search', query: '지방계약법' }]);
    expect(refineQueryLines(dropCutLine('여비 규정 별표\n국외 출장 숙박', 'max_tokens'), [], 3)).toEqual(['여비 규정 별표']);
  });

  it('실행기의 두 자리가 끊긴 줄을 버린다', () => {
    const src = readFileSync('src/lib/apps/pipeline.ts', 'utf8');
    expect(src).toContain('researchPlanLines(dropCutLine(response.text, response.stopReason)');
    expect(src).toContain('refineQueryLines(dropCutLine(response.text, response.stopReason)');
  });
});
