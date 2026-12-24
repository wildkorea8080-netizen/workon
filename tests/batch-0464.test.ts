// 읽힌 문서가 없는 비서의 직원 창·시민 창(2026-12-19) — 찾을 문서가 없으면 문서 찾기가 근거 안내를 붙이지 않아,
// 로그인 없는 창이 참고 자료 없이 모델을 불러 일반 지식으로 쓴 답이 규정·안내 답처럼 나갈 수 있었다(규정 파일을 올리기 전의 협회가 그랬다).
// 이제 찾을 곳이 없으면(searched: false) 모델을 부르지 않고 정해 둔 안내로 답한다.
import { describe, expect, it, vi } from 'vitest';
import { prepareLikeChat, type AgentDocument, type DocSearchDeps } from '@/lib/capabilities/doc-search';
import type { NodaContextResult } from '@/lib/noda';
import type { LlmStreamEvent } from '@/lib/llm/types';
import { askStaff, staffKeyHash, type StaffAgent, type StaffAskDeps, type StaffAskEvent } from '@/lib/staff-ask/service';
import { STAFF_ASK_MESSAGES } from '@/lib/staff-ask/spec';
import { askPublic, type LogPatch, type PublicAskDeps, type PublicAskEvent } from '@/lib/public-ask/service';
import { PUBLIC_ASK_MESSAGES } from '@/lib/public-ask/spec';

const AGENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const DOC = '11111111-2222-4333-8444-555555555555';

function searchDeps(docs: AgentDocument[], over: Partial<DocSearchDeps> = {}) {
  const fetchContext = vi.fn(async (): Promise<NodaContextResult> => ({ context: `[1] ${DOC}__복무.hwp p.3\n연차는 15일`, sources: [{ n: 1, chunk_id: 'c1', doc_id: 'd1', filename: `${DOC}__복무.hwp`, similarity: 0.9 }], dropped: 0 }));
  const d: DocSearchDeps = {
    documentsOf: async () => docs,
    visibleDepartmentsOf: async () => [],
    fetchContext,
    findDocuments: async () => [],
    deleteOrphan: async () => {},
    orgTypeOf: async () => null,
    commonDocumentsOf: async () => [],
    fetchCommonContext: async () => ({ context: '', sources: [], dropped: 0 }),
    findCommonDocuments: async () => [],
    deleteCommonOrphan: async () => {},
    log: async () => {},
    ...over,
  };
  return { d, fetchContext };
}
const ready: AgentDocument = { id: DOC, title: '복무 규정', file_name: '복무.hwp', noda_status: 'ready', visibility: 'organization', department_id: 'x' };

describe('prepareLikeChat의 searched', () => {
  it('문서가 없거나 읽힌 문서가 없으면 false — NODA를 부르지 않는다', async () => {
    for (const docs of [[], [{ ...ready, noda_status: 'reading' }], [{ ...ready, noda_status: 'failed' }]] as AgentDocument[][]) {
      const { d, fetchContext } = searchDeps(docs);
      const out = await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '연차' }, d);
      expect(out).toMatchObject({ chunks: [], searched: false });
      expect(out!.systemAddendum).toBeUndefined();
      expect(fetchContext).not.toHaveBeenCalled();
    }
  });
  it('읽힌 문서가 있으면 true — 근거를 못 찾았어도', async () => {
    expect(await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '연차' }, searchDeps([ready]).d)).toMatchObject({ searched: true });
    const empty = searchDeps([ready], { fetchContext: async () => ({ context: '', sources: [], dropped: 0 }) });
    const out = await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '요리법' }, empty.d);
    expect(out).toMatchObject({ chunks: [], searched: true });
    expect(out!.systemAddendum).toContain('[문서 검색 결과 없음]');
  });
  it('비서 문서는 없어도 근거가 될 공통 문서가 있으면 true', async () => {
    const { d } = searchDeps([], {
      orgTypeOf: async () => '협회단체',
      commonDocumentsOf: async () => [{ id: '99999999-2222-4333-8444-555555555555', title: '보조금 지침', org_type: '협회단체', noda_status: 'ready', replaces_id: null, retired_at: null, edition_year: 2026 }] as never,
    });
    expect(await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '보조금' }, d)).toMatchObject({ searched: true });
  });
});

// ── 직원 바로 묻기 ──
const KEY = 'K'.repeat(43);
const ORG = '11111111-1111-4111-8111-111111111111';
const A1 = '22222222-2222-4222-8222-222222222222';
const staffAgent: StaffAgent = {
  id: A1, name: '기관 규정 안내 비서', description: null, department_id: 'dept', model_id: null, system_prompt: '규정 안내',
  organization_id: ORG, tier: 'official', visibility: 'organization', is_active: true, is_published: true, deleted_at: null,
  agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} },
};
function staffDeps(over: Partial<StaffAskDeps> = {}) {
  const finishLog = vi.fn(async () => {});
  const logUsage = vi.fn(async () => {});
  const stream = vi.fn(async function* (): AsyncGenerator<LlmStreamEvent> {
    yield { type: 'text', text: '일반 지식 답' } as LlmStreamEvent;
    yield { type: 'done', usage: { model: 'm', input_tokens: 1, output_tokens: 1 }, stopReason: 'end_turn' } as unknown as LlmStreamEvent;
  });
  const d: StaffAskDeps = {
    loadSettingsByKeyHash: async (h: string) => (h === staffKeyHash(KEY) ? { organization_id: ORG, enabled: true, agent_ids: [A1], daily_cap: 100 } : null),
    loadOrg: async () => ({ id: ORG, name: '협회', status: 'active', logo_url: null, theme_color: null, type: null, allowed_ips: [] }),
    loadAgents: async () => [staffAgent],
    orgBudgetExhausted: async () => false,
    claim: async () => ({ status: 'ok', id: 'log-1' }),
    passesFilter: async () => true,
    prepare: async () => ({ chunks: [], searched: false }),
    resolveModel: async () => 'm',
    stream,
    finishLog,
    logUsage,
    now: () => Date.parse('2026-12-19T03:00:00Z'),
    ...over,
  } as never;
  return { d, finishLog, logUsage, stream };
}

describe('직원 바로 묻기 — 읽힌 규정 파일 없음', () => {
  it('모델을 부르지 않고 정해 둔 안내로 답하며 no_source로 기록한다', async () => {
    const { d, finishLog, logUsage, stream } = staffDeps();
    const r = await askStaff({ key: KEY, ip: null, agentId: A1, question: '출장비는?' }, d);
    if (!r.ok) throw new Error('거절됨');
    const events: StaffAskEvent[] = [];
    for await (const e of r.events) events.push(e);
    expect(events).toEqual([
      { type: 'delta', text: STAFF_ASK_MESSAGES.noDocuments },
      { type: 'done', found: false, chunks: [], unverified: [], weekdayNote: null, handoffId: 'log-1' }, // handoffId(0145) — 문서가 없어 못 답한 질문도 담당자에게 남길 수 있다
    ]);
    expect(stream).not.toHaveBeenCalled();
    expect(logUsage).not.toHaveBeenCalled();
    expect(finishLog).toHaveBeenCalledWith('log-1', { result: 'no_source' });
  });
  it('찾을 문서가 있었으면(근거 없음이어도) 예전처럼 모델에게 묻는다', async () => {
    const { d, stream } = staffDeps({ prepare: async () => ({ chunks: [], systemAddendum: '[문서 검색 결과 없음]', searched: true }) });
    const r = await askStaff({ key: KEY, ip: null, agentId: A1, question: '출장비는?' }, d);
    if (!r.ok) throw new Error('거절됨');
    for await (const _ of r.events) void _;
    expect(stream).toHaveBeenCalledTimes(1);
  });
});

// ── 시민 상담 ──
describe('시민 상담 — 읽힌 안내 자료 없음', () => {
  it('모델을 부르지 않고 정해 둔 안내·연락처로 답한다', async () => {
    const logs: LogPatch[] = [];
    const stream = vi.fn();
    const contacts = [{ name: '체육시설팀', phone: '02-000-0000', note: '' }];
    const d: PublicAskDeps = {
      loadOrg: async () => ({ id: 'o1', name: '시험공단', status: 'active', logo_url: null, theme_color: null }),
      loadSettings: async () => ({ enabled: true, agent_id: 'a1', notice: '', faq: [], contacts, allowed_origins: [], ip_daily_cap: 20, org_daily_cap: 500 }),
      loadAgent: async () => ({ id: 'a1', organization_id: 'o1', department_id: 'd1', tier: 'public', deleted_at: null, is_active: true, model_id: null, system_prompt: '' }),
      orgBudgetExhausted: async () => false,
      claim: async () => ({ status: 'ok', id: 'log1' }),
      passesFilter: async () => true,
      prepare: async () => ({ chunks: [], searched: false }),
      resolveModel: async () => 'm',
      stream: stream as never,
      finishLog: async (_id, patch) => { logs.push(patch); },
      logUsage: async () => {},
      now: () => Date.parse('2026-12-19T03:00:00Z'),
    };
    const r = await askPublic({ slug: 'test', question: '환불은?', ip: '203.0.113.5' }, d);
    if (!r.ok) throw new Error('거절됨');
    const events: PublicAskEvent[] = [];
    for await (const e of r.events) events.push(e);
    expect(events[0]).toEqual({ type: 'delta', text: PUBLIC_ASK_MESSAGES.noDocuments });
    expect(events[1]).toMatchObject({ type: 'done', found: false, sources: [], contacts: [{ name: '체육시설팀' }] });
    expect(stream).not.toHaveBeenCalled();
    expect(logs).toEqual([{ result: 'no_source', question: '환불은?', answer: PUBLIC_ASK_MESSAGES.noDocuments, sources: [] }]);
  });
});
