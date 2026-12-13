// 앱 AI 조사 단계 고침(2026-12-13 — 실제 법령·나라장터·모델로 돌려 찾음)
// ① 도구 이름에 숫자가 들어(g2b_search_bids) 조사 계획 줄이 버려져 나라장터를 한 번도 부르지 못했다
// ② '…시행령 제25조'의 조문 번호가 법령 이름으로 가 전문 앞부분만 왔다
// ③ 결과를 이어 붙인 뒤 6,000자에서 잘라 앞 조회(법령 전문)가 길면 뒤 조회가 빠졌다
// ④ 설명 문장으로 법령을 찾아 모두 못 찾았다 — 도구마다 조회어 쓰는 법을 이른다
import { describe, expect, it, vi } from 'vitest';
import { APP_LOOKUP_OUTPUT_MAX, APP_RESEARCH_ITEM_MAX, researchPlanLines, splitArticleQuery, type AppStep } from '@/lib/apps/definition';
import { RESEARCH_TOOL_HINTS, researchSystem, runAppIntermediateSteps, type AppStepRecord } from '@/lib/apps/pipeline';

const step: AppStep = { name: '조사', instruction: '계약 방법과 유사 공고를 찾으세요.', research: { tools: ['law_search', 'law_article', 'g2b_search_bids'], rounds: 2 } };
const final: AppStep = { name: '작성', instruction: '정리하세요.' };

function run(plans: string[], lookup: (tool: string, q: string, article?: string) => Promise<{ content: string; sources: never[] }>) {
  let call = 0;
  const records: AppStepRecord[] = [step, final].map((s) => ({ name: s.name, status: 'pending' }));
  const lookupFn = vi.fn(lookup);
  const args = {
    steps: [step, final], records, model: 'm', system: 's', messages: [{ role: 'user' as const, content: '청소용역' }],
    usage: { model: 'm', input_tokens: 0, output_tokens: 0 },
    complete: vi.fn(async () => ({ text: plans[call++] ?? '끝', usage: { model: 'm', input_tokens: 1, output_tokens: 1 } })),
    update: () => {}, guard: async () => {}, lookup: lookupFn as never,
  };
  return { args, records, lookupFn };
}

describe('조사 계획 줄', () => {
  it('숫자가 든 도구 이름도 받는다', () => {
    expect(researchPlanLines('g2b_search_bids: 청소용역', ['g2b_search_bids'], [], 3)).toEqual([{ tool: 'g2b_search_bids', query: '청소용역' }]);
  });
  it('조회어 끝의 조문을 번호로 뗀다', () => {
    expect(splitArticleQuery('지방계약법 시행령 제25조')).toEqual({ query: '지방계약법 시행령', article: '25' });
    expect(splitArticleQuery('공무원 여비 규정 제16조의2 제1항')).toEqual({ query: '공무원 여비 규정', article: '16' });
    expect(splitArticleQuery('지방계약법 시행령')).toBeNull();
    expect(splitArticleQuery('제25조')).toBeNull();
  });
  it('도구마다 조회어 쓰는 법을 지시에 싣는다', () => {
    const text = researchSystem('s', step, step.research!, [], '', 3, 1);
    expect(text).toContain(`- law_search: 법령 검색(국가법령정보) — ${RESEARCH_TOOL_HINTS.law_search}`);
    expect(text).toContain("'법령 이름 제N조'");
    expect(text).toContain("공고명에 든 낱말 하나");
  });
});

describe('조사 실행', () => {
  it('조문 본문은 번호를 따로 넘기고, 나라장터도 부른다', async () => {
    const { args, lookupFn } = run(['law_article: 지방계약법 시행령 제25조\ng2b_search_bids: 청소용역'], async () => ({ content: '결과', sources: [] }));
    await runAppIntermediateSteps(args as never);
    expect(lookupFn.mock.calls).toEqual([['law_article', '지방계약법 시행령', '25'], ['g2b_search_bids', '청소용역']]);
  });
  it('조회 하나가 길어도 뒤 조회가 결과에 남는다', async () => {
    const long = '가'.repeat(APP_LOOKUP_OUTPUT_MAX * 2);
    const { args, records } = run(['law_article: 지방계약법 시행령 제25조\ng2b_search_bids: 청소용역'], async (tool) => ({ content: tool === 'law_article' ? long : '강동구의회 청사 청소용역', sources: [] }));
    await runAppIntermediateSteps(args as never);
    const out = String(records[0].output);
    expect(out).toContain('강동구의회 청사 청소용역');
    expect(out).toContain('이 조회 결과가 길어 앞부분만 넣었습니다');
    expect(out.length).toBeLessThan(APP_RESEARCH_ITEM_MAX * 2 + 1000);
  });
});
