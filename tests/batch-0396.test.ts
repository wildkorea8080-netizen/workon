import { describe, it, expect } from 'vitest';
import { reconcile, uniqueCombination, COMBO_MAX } from '@/lib/work/workflows/settlement/reconcile';
import { settlementReportValues } from '@/lib/work/workflows/settlement/report';

/**
 * 예산·정산 대사 — 여러 증빙을 합친 거래(1:N)·한 증빙을 나눈 거래(N:1)(2026-12-06). 전에는 1:1로만 맞춰
 * 출장비처럼 영수증 여러 장으로 한 번 집행한 거래가 '증빙 없음', 영수증들은 '대응 없는 증빙'으로 남았고
 * 대사표·정산 보고의 '증빙 없는 금액'이 부풀었다. 3일 안·같은 거래처에서 합이 꼭 같은 묶음이 하나뿐일 때만 맞춘다.
 */
const table = (columns: string[], rows: (string | number | null)[][]) => ({ id: 't1', title: 't', cells: [columns, ...rows], merges: [], header: { from: 0, to: 0 }, columns });
const ledger = (rows: (string | number | null)[][]) => ({ id: 'a', name: '집행.xlsx', purpose: 'data', text: '', warnings: [], tables: [table(['일자', '과목', '적요', '거래처', '금액'], rows)] });
const receipts = (rows: (string | number | null)[][]) => ({ id: 'b', name: '전표.xlsx', purpose: 'evidence', text: '', warnings: [], tables: [table(['결제일', '가맹점', '승인금액'], rows)] });

describe('정산 대사 — 여러 증빙·나눈 증빙', () => {
  it('합이 꼭 같은 묶음이 하나뿐일 때만 고른다', () => {
    expect(uniqueCombination([10, 20, 30], (x) => x, 50)!.sort()).toEqual([20, 30]);
    expect(uniqueCombination([10, 20, 30, 40], (x) => x, 50)).toBeNull(); // 10+40, 20+30 — 여럿
    expect(uniqueCombination([10, 20], (x) => x, 10)).toBeNull(); // 한 장은 묶음이 아님
    expect(uniqueCombination([1, 1, 1, 1, 1], (x) => x, 5)).toBeNull(); // COMBO_MAX를 넘는 수
    expect(COMBO_MAX).toBe(4);
  });

  it('영수증 여러 장의 합으로 집행한 거래(1:N)를 맞춘다', () => {
    const r = reconcile({
      sources: [
        ledger([['2026-09-10', '여비', '출장', '가호텔', 450_000]]),
        receipts([['2026-09-09', '가호텔', 300_000], ['2026-09-10', '가호텔', 150_000], ['2026-09-20', '나식당', 30_000]]),
      ],
      period: '9월',
    });
    const t = r.transactions[0];
    expect(t.evidenceId).toBe('R1+R2');
    expect(t.flags).toEqual(['multi_evidence']);
    expect(r.evidence.find((e) => e.id === 'R1')!.transactionIds).toEqual(['T1']);
    expect(r.evidence.find((e) => e.id === 'R3')!.flags).toContain('unmatched');
    expect(r.totals.unevidenced).toBe(0);
    expect(r.review.find((x) => x.code === 'MULTI_EVIDENCE')!.message).toContain('T1');
    expect(r.review.find((x) => x.code === 'UNEVIDENCED')).toBeUndefined();
  });

  it('한 증빙을 나눠 집행한 거래(N:1)를 맞춘다', () => {
    const r = reconcile({
      sources: [
        ledger([['2026-09-05', '회의비', '간담회 1차', '다식당', 120_000], ['2026-09-05', '회의비', '간담회 2차', '다식당', 80_000]]),
        receipts([['2026-09-05', '다식당', 200_000]]),
      ],
      period: '9월',
    });
    expect(r.transactions.map((t) => [t.evidenceId, t.flags.includes('shared_evidence')])).toEqual([['R1', true], ['R1', true]]);
    expect(r.evidence[0].transactionIds).toEqual(['T1', 'T2']);
    expect(r.evidence[0].flags).not.toContain('unmatched');
    expect(r.totals.unevidenced).toBe(0);
    expect(r.review.map((x) => x.code)).toContain('SHARED_EVIDENCE');
  });

  it('묶음이 여럿이거나 날짜·거래처가 맞지 않으면 짐작하지 않는다', () => {
    const many = reconcile({
      sources: [ledger([['2026-09-10', '여비', '출장', '가호텔', 50_000]]), receipts([['2026-09-10', '가호텔', 10_000], ['2026-09-10', '가호텔', 20_000], ['2026-09-10', '가호텔', 30_000], ['2026-09-10', '가호텔', 40_000]])],
      period: '9월',
    });
    expect(many.transactions[0].flags).toContain('unevidenced');
    const far = reconcile({
      sources: [ledger([['2026-09-10', '여비', '출장', '가호텔', 450_000]]), receipts([['2026-09-01', '가호텔', 300_000], ['2026-09-10', '가호텔', 150_000]])],
      period: '9월',
    });
    expect(far.transactions[0].flags).toContain('unevidenced');
    const other = reconcile({
      sources: [ledger([['2026-09-10', '여비', '출장', '가호텔', 450_000]]), receipts([['2026-09-10', '라호텔', 300_000], ['2026-09-10', '가호텔', 150_000]])],
      period: '9월',
    });
    expect(other.transactions[0].flags).toContain('unevidenced');
  });

  it('정산 보고 한글 파일에도 줄이 실린다', () => {
    const r = reconcile({
      sources: [ledger([['2026-09-10', '여비', '출장', '가호텔', 450_000]]), receipts([['2026-09-09', '가호텔', 300_000], ['2026-09-10', '가호텔', 150_000]])],
      period: '9월',
    });
    const v = settlementReportValues({ title: '9월 정산', period: '9월', result: r, departmentName: null, today: '2026-12-06' });
    expect(v['추진 경과']).toContain('여러 증빙의 합으로 맞춘 집행: 1건');
    expect(v['추진 경과']).toContain('증빙과 맞춘 집행: 1건 / 1건');
  });
});
