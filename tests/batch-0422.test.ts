// 업무 작업의 오늘 날짜·요일(2026-12-13) — 대화·입력형 앱에는 오늘 날짜와 달력을 실었지만(today-prompt.ts) 업무 작업의
// 칸 채우기(공문·보고서 등)와 질문별 답(민원 회신·감사 요구자료)에는 없어, 직원이 '다음 주 금요일까지'라고 적으면 날짜를 셀 수 없었다.
// 달력을 실어도 모델이 요일을 틀리므로(batch-0420) 판의 확인 사항에도 '날짜와 맞지 않는 요일'을 남긴다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { computeReviewItems } from '@/lib/work/review';
import type { DocumentField } from '@/lib/work/types';

const NOW = Date.UTC(2026, 11, 13, 3, 0, 0);
const field = (id: string, value: string, origin: DocumentField['origin'] = 'ai'): DocumentField =>
  ({ id, label: id === 'body' ? '본문' : '제목', kind: 'marker', type: 'paragraph', required: false, locked: false, value, origin, evidenceIds: [], hint: null });

describe('확인 사항 — 날짜와 맞지 않는 요일', () => {
  it('틀린 요일은 경고로, 칸과 실제 요일을 적는다', () => {
    const items = computeReviewItems({ fields: [field('body', '접수 기간: 2027. 1. 5.(화) ~ 1. 16.(금)')], missing: [], knownText: '2027. 1. 5. 1. 16.', testMode: false, now: NOW });
    const hit = items.find((i) => i.code === 'WEEKDAY_MISMATCH');
    expect(hit).toMatchObject({ severity: 'warning', field_ids: ['body'] });
    expect(hit?.message).toContain('본문');
    expect(hit?.message).toContain('1. 16.(금)은 2027년이면 토요일');
  });

  it('맞는 요일·직원이 고친 칸도 본다(틀린 요일은 누가 썼든 틀림)', () => {
    expect(computeReviewItems({ fields: [field('body', '2026년 12월 18일(금)까지')], missing: [], knownText: '2026년 12월 18일', testMode: false, now: NOW })
      .some((i) => i.code === 'WEEKDAY_MISMATCH')).toBe(false);
    expect(computeReviewItems({ fields: [field('body', '2026년 12월 15일(월)', 'user')], missing: [], knownText: '', testMode: false, now: NOW })
      .some((i) => i.code === 'WEEKDAY_MISMATCH')).toBe(true);
  });
});

describe('업무 모델 프롬프트에 오늘 날짜', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('칸 채우기·질문별 답은 시스템 프롬프트에 todayAddendum을 싣는다', () => {
    expect(read('src/lib/work/generation/compose.ts')).toMatch(/todayAddendum\(\)/);
    expect(read('src/lib/work/workflows/qa/model.ts')).toMatch(/todayAddendum\(\)/);
  });
});

describe('칸 글의 내부 원자료 id', () => {
  const ID = '046e4908-7214-49c1-a076-baa65f940edf';
  it('실제 모델이 옮겨 적은 꼴을 걷어낸다 — 괄호째·앞말째·여럿', async () => {
    const { stripInternalIds } = await import('@/lib/work/generation/strip-ids');
    expect(stripInternalIds(`「가상-이용안내.txt」(원자료 ${ID})를 근거로 하며`)).toBe('「가상-이용안내.txt」를 근거로 하며');
    expect(stripInternalIds(`근거: 원자료 id=${ID} 3쪽`)).toBe('근거: 3쪽');
    expect(stripInternalIds(`자료(${ID}, ${ID})에 따르면`)).toBe('자료에 따르면');
    expect(stripInternalIds(`첫 줄 ${ID}\n둘째 줄`)).toBe('첫 줄\n둘째 줄');
    expect(stripInternalIds('id가 없는 글은 그대로 (괄호) 2026-12-13')).toBe('id가 없는 글은 그대로 (괄호) 2026-12-13');
  });
  it('칸 채우기·질문별 답의 결과 글에 쓰인다(인용문은 원문 대조라 그대로)', async () => {
    const { parseComposeOutput } = await import('@/lib/work/generation/compose');
    // 칸 채우기는 모델 출력을 그대로 받는다 — FAQ 주요 내용은 형식상 sourceId를 품은 JSON이라 여기서 걷으면 FAQ 검사가 깨진다
    const faqJson = JSON.stringify({ items: [{ question: '질문', answer: '답', sourceId: ID, quote: '원문', status: 'grounded' }] });
    const out = parseComposeOutput(JSON.stringify({ fields: { s1: { value: faqJson, evidence: [ID] } } }), ['s1'], [ID]);
    expect(out.values.s1).toEqual({ value: faqJson, evidenceIds: [ID] });
    // 걷어내기는 실행기가 FAQ를 이름으로 바꾼 뒤 모든 칸에 한다
    const { readFileSync } = await import('node:fs');
    const exec = readFileSync('src/lib/work/runs/executor.ts', 'utf8');
    const faqAt = exec.indexOf('verifyFaq(output.value');
    const stripAt = exec.indexOf('v.value = stripInternalIds(v.value)');
    expect(faqAt).toBeGreaterThan(0);
    expect(stripAt).toBeGreaterThan(faqAt);
    const { verifyFaq, formatFaq } = await import('@/lib/work/workflows/faq/verify');
    const { stripInternalIds } = await import('@/lib/work/generation/strip-ids');
    const sources = [{ id: ID, name: '이용안내.txt', text: '원문 그대로의 글' }];
    const items = verifyFaq(JSON.stringify({ items: [{ question: '질문', answer: '답', sourceId: ID, quote: '원문 그대로', status: 'grounded' }] }), sources, 3);
    const formatted = formatFaq(items, sources);
    expect(stripInternalIds(formatted)).toBe(formatted);
    expect(stripInternalIds(`개요(원자료 ${ID})입니다.`)).toBe('개요입니다.');
    const { parseQa } = await import('@/lib/work/workflows/qa/model');
    const qa = parseQa(JSON.stringify({ questions: [{ text: '질문', quote: `원문 ${ID}`, sourceId: ID }], answers: [{ question: 1, text: `답(id=${ID})`, evidence: [ID], status: 'answered' }] }));
    expect(qa.answers[0].text).toBe('답');
    expect(qa.questions[0].quote).toBe(`원문 ${ID}`);
  });
});
