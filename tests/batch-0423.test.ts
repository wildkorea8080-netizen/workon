// 시민 상담 답의 날짜와 요일 맞대기(2026-12-13) — 직원 대화와 같은 맞대기를 시민 답에도
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { askPublic, type PublicAskDeps, type PublicAskEvent } from '@/lib/public-ask/service';
import { weekdayCheckNote } from '@/lib/weekday-check';

const ORG = { id: 'o1', name: '시험공단', status: 'active', logo_url: null, theme_color: null };
const SETTINGS = { enabled: true, agent_id: 'a1', notice: '', faq: [], contacts: [], allowed_origins: [], ip_daily_cap: 20, org_daily_cap: 500 };
const AGENT = { id: 'a1', organization_id: 'o1', department_id: 'd1', tier: 'public', deleted_at: null, is_active: true, model_id: null, system_prompt: '시민 상담 비서' };
const CHUNK = { documentId: 'doc1', documentTitle: '접수 안내', chunkIndex: 0, n: 1, text: '접수는 2027년 1월 15일부터', similarity: 0.9, page: 1 };

function deps(answer: string): PublicAskDeps {
  return {
    loadOrg: async () => ORG,
    loadSettings: async () => SETTINGS,
    loadAgent: async () => AGENT,
    orgBudgetExhausted: async () => false,
    claim: async () => ({ status: 'ok', id: 'log1' }),
    passesFilter: async () => true,
    prepare: async () => ({ chunks: [CHUNK], systemAddendum: '참고 자료: [1] 접수는 2027년 1월 15일부터' }),
    resolveModel: async () => 'claude-sonnet-4-6',
    async *stream() {
      yield { type: 'text', text: answer };
      yield { type: 'done', usage: { model: 'claude-sonnet-4-6', input_tokens: 10, output_tokens: 5 }, stopReason: 'end_turn' };
    },
    finishLog: async () => {},
    logUsage: async () => {},
    now: () => Date.parse('2026-12-13T03:00:00Z'),
  } as unknown as PublicAskDeps;
}

async function done(answer: string) {
  const r = await askPublic({ slug: 'test', question: '접수는 언제인가요?', ip: '203.0.113.5' }, deps(answer));
  if (!r.ok) throw new Error('rejected');
  const out: PublicAskEvent[] = [];
  for await (const e of r.events) out.push(e);
  return out.at(-1) as Extract<PublicAskEvent, { type: 'done' }>;
}

describe('시민 상담 답의 요일 맞대기', () => {
  it('어긋난 요일이면 done에 시민용 안내(담당 부서에 확인)를 싣는다', async () => {
    const ev = await done('접수는 2027년 1월 16일(금)까지입니다 [1].');
    expect(ev.weekdayNote).toBe('날짜와 맞지 않는 요일: 2027년 1월 16일(금)은 토요일 — 담당 부서에 확인해 주세요');
  });
  it('맞는 요일·요일 없는 답이면 null', async () => {
    expect((await done('접수는 2027년 1월 15일(금)부터입니다 [1].')).weekdayNote).toBeNull();
    expect((await done('접수는 2027년 1월 15일부터입니다 [1].')).weekdayNote).toBeNull();
  });
  it('직원 화면의 문구는 그대로', () => {
    expect(weekdayCheckNote([{ written: '1. 16.(금)', year: 2027, actual: '토' }])).toBe('날짜와 맞지 않는 요일: 1. 16.(금)은 2027년이면 토요일 — 직접 확인하세요');
  });
  it('시민 상담 화면(미리 보기 포함)이 안내를 그린다', () => {
    const ui = readFileSync('src/components/public-ask/PublicAskChat.tsx', 'utf8');
    expect(ui).toContain('t.weekdayNote');
  });
});
