// tests/batch-0393.test.ts
// 정산 보고(2026-12-06) — 예산·정산 대사의 선택 산출물. 판의 대사 결과만 표준 보고서 양식에 옮긴다(모델 없음, 대사표와 같은 숫자).
import { describe, it, expect } from 'vitest';
import { settlementReportValues, SETTLEMENT_REPORT_MAX_ITEMS } from '@/lib/work/workflows/settlement/report';
import type { SettlementResult } from '@/lib/work/workflows/settlement/reconcile';
import { getWorkflowImpl, outputKeysOf, requiredOutputKeysOf } from '@/lib/work/workflows';

function result(over: Partial<SettlementResult> = {}): SettlementResult {
  const tx = (id: string, amount: number, flags: SettlementResult['transactions'][number]['flags'], evidenceId: string | null = null, cancel = false, pairId: string | null = null) => ({
    id, source: 's', row: 2, date: '2026-09-01', item: '회의비', desc: '', vendor: '', amount, evidenceNo: '', cancel, evidenceId, pairId, flags,
  });
  return {
    schema: 'settlement/1',
    transactions: [tx('t1', 100_000, [], 'e1'), tx('t2', 50_000, ['unevidenced']), tx('t3', 30_000, ['canceled'], null, false, 't4'), tx('t4', -30_000, ['canceled'], null, true, 't3')],
    evidence: [{ id: 'e1', source: 's', row: 2, date: null, vendor: '', amount: 100_000, evidenceNo: '', ocr: false, transactionIds: ['t1'], flags: [] }],
    budget: [{ item: '회의비', budget: 120_000, executed: 150_000, balance: -30_000 }],
    totals: { budget: 120_000, executed: 150_000, balance: -30_000, evidenced: 100_000, unevidenced: 50_000 },
    rules: [],
    unreadable: [],
    review: [{ severity: 'blocking', code: 'OVER_BUDGET', message: '회의비가 예산을 30,000원 넘었습니다.' }, { severity: 'info', code: 'X', message: '정보' }],
    notes: [],
    ...over,
  };
}

describe('정산 보고 칸', () => {
  it('총괄·과목·대사 결과·확인할 사항을 대사 결과 숫자 그대로', () => {
    const v = settlementReportValues({ title: '9월 사업비', period: '2026년 9월', result: result(), departmentName: '기획팀', today: '2026. 12. 6.' });
    expect(v['제목']).toBe('9월 사업비 정산 보고');
    expect(v['작성부서']).toBe('기획팀');
    expect(v['개요']).toContain('○ 대상 기간: 2026년 9월');
    expect(v['개요']).toContain('지급·전표 입력은 하지 않았습니다');
    expect(v['추진 경과']).toContain('○ 증빙과 맞춘 집행: 1건 / 2건');
    expect(v['추진 경과']).toContain('○ 취소로 서로 상쇄한 집행: 1쌍');
    expect(v['추진 경과']).toContain('○ 증빙을 찾지 못한 집행: 1건');
    expect(v['주요 내용']).toContain('○ 예산 120,000원 · 집행 150,000원 · 잔액 -30,000원');
    expect(v['주요 내용']).toContain('○ 회의비: 예산 120,000원 · 집행 150,000원 · 잔액 -30,000원');
    expect(v['향후 계획']).toContain('○ 회의비가 예산을 30,000원 넘었습니다.');
    expect(v['향후 계획']).not.toContain('정보');
  });

  it('제목이 이미 정산으로 끝나면 겹치지 않고, 모르는 예산은 확인 필요, 과목이 많으면 엑셀 참고', () => {
    const many = Array.from({ length: SETTLEMENT_REPORT_MAX_ITEMS + 3 }, (_, i) => ({ item: `과목${i}`, budget: null, executed: i, balance: null }));
    const v = settlementReportValues({ title: '2026년 9월 사업비 정산', period: '', result: result({ budget: many, totals: { budget: null, executed: 0, balance: null, evidenced: 0, unevidenced: 0 }, review: [] }), departmentName: null, today: 'x' });
    expect(v['제목']).toBe('2026년 9월 사업비 정산 보고');
    expect(v['작성부서']).toBeUndefined();
    expect(v['개요']).not.toContain('대상 기간');
    expect(v['주요 내용']).toContain('○ 예산 확인 필요');
    expect(v['주요 내용']).toContain('○ 그 밖의 과목 3개는 대사표 엑셀 참고');
    expect(v['향후 계획']).toContain('확인할 사항은 없습니다');
  });

  it('정산은 보고를 함께 만들지만 검토 완료는 대사표만 요구', () => {
    const impl = getWorkflowImpl('settlement')!;
    expect(outputKeysOf(impl)).toEqual(['reconciliation', 'settlementReport']);
    expect(requiredOutputKeysOf(impl)).toEqual(['reconciliation']);
  });
});
