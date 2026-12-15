// 직원 바로 묻기(0143) — 열쇠·IP·비서 확인과 질문 한 번(가짜 바깥)
import { describe, expect, it, vi } from 'vitest';
import type { LlmStreamEvent } from '@/lib/llm/types';
import type { RetrievedChunk } from '@/lib/db';
import { askStaff, loadStaffConfig, resolveStaffAccess, staffKeyHash, type StaffAgent, type StaffAskDeps, type StaffAskEvent } from '@/lib/staff-ask/service';

const KEY = 'K'.repeat(43);
const ORG = '11111111-1111-4111-8111-111111111111';
const A1 = '22222222-2222-4222-8222-222222222222';
const A2 = '33333333-3333-4333-8333-333333333333';
const DEPT = '44444444-4444-4444-8444-444444444444';

const agent = (id: string, over: Partial<StaffAgent> = {}): StaffAgent => ({
  id, name: id === A1 ? '기관 규정 안내 비서' : '복무 비서', description: null, department_id: DEPT, model_id: null, system_prompt: '규정 안내',
  organization_id: ORG, tier: 'official', visibility: 'organization', is_active: true, is_published: true, deleted_at: null,
  agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} }, ...over,
});

const chunk: RetrievedChunk = { documentId: '55555555-5555-4555-8555-555555555555', documentTitle: '복무규정', chunkIndex: 0, n: 1, text: '연가는 연 21일', similarity: 0.91, page: 12, section: '제3장' };

function deps(over: Partial<StaffAskDeps> = {}): StaffAskDeps & { finishLog: ReturnType<typeof vi.fn>; logUsage: ReturnType<typeof vi.fn> } {
  return {
    loadSettingsByKeyHash: async (h: string) => (h === staffKeyHash(KEY) ? { organization_id: ORG, enabled: true, agent_ids: [A1, A2], daily_cap: 1000 } : null),
    loadOrg: async () => ({ id: ORG, name: '협회', status: 'active', logo_url: null, theme_color: null, type: '협회단체', allowed_ips: [] }),
    loadAgents: async (ids: string[]) => ids.map((id) => agent(id)),
    orgBudgetExhausted: async () => false,
    claim: async () => ({ status: 'ok', id: 'log-1' }),
    passesFilter: async () => true,
    prepare: async () => ({ chunks: [chunk], systemAddendum: '[1] 연가는 연 21일' }),
    resolveModel: async () => 'claude-sonnet-4-6',
    async *stream(): AsyncGenerator<LlmStreamEvent> {
      yield { type: 'text', text: '연가는 21일입니다 [1]' } as LlmStreamEvent;
      yield { type: 'done', usage: { model: 'claude-sonnet-4-6', input_tokens: 100, output_tokens: 20 }, stopReason: 'end_turn' } as unknown as LlmStreamEvent;
    },
    finishLog: vi.fn(async () => {}),
    logUsage: vi.fn(async () => {}),
    now: () => Date.parse('2026-12-15T03:00:00Z'),
    ...over,
  } as never;
}

async function collect(events: AsyncGenerator<StaffAskEvent>) {
  const out: StaffAskEvent[] = [];
  for await (const e of events) out.push(e);
  return out;
}

describe('열쇠·IP·비서 확인', () => {
  it('열쇠 꼴 틀림·모르는 열쇠 → 401', async () => {
    expect(await resolveStaffAccess('짧음', null, deps())).toMatchObject({ ok: false, status: 401 });
    expect(await resolveStaffAccess('Z'.repeat(43), null, deps())).toMatchObject({ ok: false, status: 401 });
  });
  it('꺼짐·정지 기관 → 403 closed', async () => {
    const off = deps({ loadSettingsByKeyHash: async () => ({ organization_id: ORG, enabled: false, agent_ids: [A1], daily_cap: 10 }) });
    expect(await resolveStaffAccess(KEY, null, off)).toMatchObject({ status: 403, code: 'closed' });
    const stop = deps({ loadOrg: async () => ({ id: ORG, name: '협회', status: 'suspended', logo_url: null, theme_color: null, type: null, allowed_ips: [] }) });
    expect(await resolveStaffAccess(KEY, null, stop)).toMatchObject({ status: 403, code: 'closed' });
  });
  it('접속 허용 IP 밖 → 403, 안 → 통과, IP 목록을 못 읽으면 던짐', async () => {
    const ips = deps({ loadOrg: async () => ({ id: ORG, name: '협회', status: 'active', logo_url: null, theme_color: null, type: null, allowed_ips: ['10.0.0.0/8'] }) });
    expect(await resolveStaffAccess(KEY, '203.0.113.5', ips)).toMatchObject({ status: 403, code: 'ip_blocked' });
    expect(await resolveStaffAccess(KEY, '10.1.2.3', ips)).toMatchObject({ ok: true });
    // M1 — 허용 목록이 있는데 주소를 모르면 닫는다(로그인 없는 창)
    expect(await resolveStaffAccess(KEY, null, ips)).toMatchObject({ status: 403, code: 'ip_blocked' });
    await expect(resolveStaffAccess(KEY, '10.1.2.3', deps({ loadOrg: async () => { throw new Error('db'); } }))).rejects.toThrow();
  });
  it('쓸 수 없게 된 비서는 빠지고, 하나도 없으면 503', async () => {
    const one = deps({ loadAgents: async (ids) => ids.map((id) => agent(id, id === A2 ? { deleted_at: '2026-12-01T00:00:00Z' } : {})) });
    const r = await resolveStaffAccess(KEY, null, one);
    expect(r.ok && r.agents.map((a) => a.id)).toEqual([A1]);
    const none = deps({ loadAgents: async (ids) => ids.map((id) => agent(id, { is_active: false })) });
    expect(await resolveStaffAccess(KEY, null, none)).toMatchObject({ status: 503, code: 'no_agent' });
  });
  it('설정 화면 꼴 — 비서 이름만, 고른 순서대로', async () => {
    const r = await resolveStaffAccess(KEY, null, deps());
    if (!r.ok) throw new Error('거절');
    expect(loadStaffConfig(r)).toEqual({ orgName: '협회', logoUrl: null, themeColor: null, agents: [{ id: A1, name: '기관 규정 안내 비서', description: null }, { id: A2, name: '복무 비서', description: null }] });
  });
});

describe('질문 한 번', () => {
  it('목록 밖 비서 → 404, 긴 질문 → 400', async () => {
    expect(await askStaff({ key: KEY, ip: null, agentId: '66666666-6666-4666-8666-666666666666', question: '연가?' }, deps())).toMatchObject({ status: 404 });
    expect(await askStaff({ key: KEY, ip: null, agentId: A1, question: 'ㄱ'.repeat(2001) }, deps())).toMatchObject({ status: 400 });
  });
  it('예산 소진 429, 하루 상한 429, 필터 400(기록 rejected)', async () => {
    expect(await askStaff({ key: KEY, ip: null, agentId: A1, question: '연가?' }, deps({ orgBudgetExhausted: async () => true }))).toMatchObject({ status: 429, code: 'budget' });
    expect(await askStaff({ key: KEY, ip: null, agentId: A1, question: '연가?' }, deps({ claim: async () => ({ status: 'capped' }) }))).toMatchObject({ status: 429, code: 'capped' });
    const d = deps({ passesFilter: async () => false });
    expect(await askStaff({ key: KEY, ip: null, agentId: A1, question: '900101-1234567' }, d)).toMatchObject({ status: 400, code: 'rejected' });
    expect(d.finishLog).toHaveBeenCalledWith('log-1', { result: 'rejected' });
  });
  it('답 — 근거 조각(유사도 0)·사용 기록 staff_ask 쪽·기록에 글 없음', async () => {
    const d = deps();
    const r = await askStaff({ key: KEY, ip: null, agentId: A1, question: '연가 며칠?' }, d);
    if (!r.ok) throw new Error('거절');
    const events = await collect(r.events);
    const done = events.find((e) => e.type === 'done');
    expect(done).toMatchObject({ type: 'done', found: true });
    if (done?.type !== 'done') throw new Error('끝 없음');
    expect(done.chunks).toEqual([{ documentId: chunk.documentId, documentTitle: '복무규정', chunkIndex: 0, n: 1, text: '연가는 연 21일', similarity: 0, page: 12, cellRange: null, section: '제3장' }]);
    expect(d.logUsage).toHaveBeenCalledWith(DEPT, A1, expect.objectContaining({ input_tokens: 100 }));
    const patch = d.finishLog.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(patch).toEqual({ result: 'answered', input_tokens: 100, output_tokens: 20 });
  });
  it('모델 실패 → error 이벤트·기록 unavailable', async () => {
    const d = deps({ async *stream() { throw new Error('boom'); } });
    const r = await askStaff({ key: KEY, ip: null, agentId: A1, question: '연가?' }, d);
    if (!r.ok) throw new Error('거절');
    const events = await collect(r.events);
    expect(events.at(-1)).toMatchObject({ type: 'error' });
    expect(d.finishLog).toHaveBeenCalledWith('log-1', { result: 'unavailable' });
  });
});
