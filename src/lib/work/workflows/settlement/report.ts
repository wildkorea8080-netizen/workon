// src/lib/work/workflows/settlement/report.ts
import type { SettlementResult, TxFlag } from './reconcile';

/**
 * 정산 보고(2026-12-06) — 예산·정산 대사의 선택 산출물(HWPX). 모델을 부르지 않고 **판에 저장된 대사 결과**만 표준 보고서 양식에 옮긴다
 * (숫자는 대사표 엑셀과 같은 값). 비용 인정 확정·지급·전표 입력은 하지 않는다는 것을 개요에 밝힌다(카탈로그 scopeNote).
 */
export const SETTLEMENT_REPORT_KEY = 'settlementReport';
export const SETTLEMENT_REPORT_MAX_ITEMS = 10;
export const SETTLEMENT_REPORT_MAX_REVIEW = 10;

const won = (n: number | null): string => (n === null ? '확인 필요' : `${Math.round(n).toLocaleString('ko-KR')}원`);

const FLAG_LINES: [TxFlag, string][] = [
  ['unevidenced', '증빙을 찾지 못한 집행'],
  ['multi_evidence', '여러 증빙의 합으로 맞춘 집행'],
  ['shared_evidence', '한 증빙을 나눠 맞춘 집행'],
  ['duplicate_candidate', '중복 집행으로 보이는 건'],
  ['split_candidate', '분할 집행으로 보이는 건'],
  ['cancel_unpaired', '원거래를 찾지 못한 취소'],
  ['evidence_reused', '한 증빙을 여러 집행에 쓴 건'],
  ['vat_diff', '부가세만큼 금액이 다른 건'],
  ['unit_diff', '단위가 다른 것으로 보이는 건'],
  ['ocr_amount', '글자 인식(OCR)으로 읽은 증빙 금액'],
  ['not_in_budget', '승인 예산에 없는 과목'],
];

export function settlementReportValues(input: {
  title: string;
  period: string;
  result: SettlementResult;
  departmentName: string | null;
  today: string;
}): Record<string, string> {
  const { result: r } = input;
  const live = r.transactions.filter((t) => !t.cancel && !t.flags.includes('canceled'));
  const matched = live.filter((t) => t.evidenceId).length;
  const canceledPairs = r.transactions.filter((t) => t.cancel && t.pairId).length;
  const out: Record<string, string> = {
    // 작업 제목이 이미 '…정산'으로 끝나면 '정산 정산 보고'가 되지 않게
    제목: /정산\s*$/.test(input.title.trim()) ? `${input.title.trim()} 보고` : `${input.title.trim()} 정산 보고`,
    작성일: input.today,
  };
  if (input.departmentName) out['작성부서'] = input.departmentName;

  out['개요'] = [
    input.period ? `○ 대상 기간: ${input.period}` : null,
    `○ 대사 자료: 집행 ${r.transactions.length}건 · 증빙 ${r.evidence.length}건 · 예산 과목 ${r.budget.length}개`,
    '○ 프로그램이 예산·집행·증빙을 맞춰 본 결과를 옮긴 보고입니다. 비용 인정 확정·지급·전표 입력은 하지 않았습니다.',
  ].filter((l): l is string => l !== null).join('\n');

  const flagLines = FLAG_LINES.map(([flag, label]) => {
    const n = r.transactions.filter((t) => t.flags.includes(flag)).length;
    return n > 0 ? `○ ${label}: ${n}건` : null;
  }).filter((l): l is string => l !== null);
  const unmatchedEvidence = r.evidence.filter((e) => e.flags.includes('unmatched')).length;
  out['추진 경과'] = [
    '□ 대사 결과',
    `○ 증빙과 맞춘 집행: ${matched}건 / ${live.length}건`,
    canceledPairs > 0 ? `○ 취소로 서로 상쇄한 집행: ${canceledPairs}쌍` : null,
    ...flagLines,
    unmatchedEvidence > 0 ? `○ 집행과 맞추지 못한 증빙: ${unmatchedEvidence}건` : null,
  ].filter((l): l is string => l !== null).join('\n');

  const items = r.budget.slice(0, SETTLEMENT_REPORT_MAX_ITEMS).map((b) => `○ ${b.item}: 예산 ${won(b.budget)} · 집행 ${won(b.executed)} · 잔액 ${won(b.balance)}`);
  const more = r.budget.length > SETTLEMENT_REPORT_MAX_ITEMS ? [`○ 그 밖의 과목 ${r.budget.length - SETTLEMENT_REPORT_MAX_ITEMS}개는 대사표 엑셀 참고`] : [];
  out['주요 내용'] = [
    '□ 집행 총괄',
    `○ 예산 ${won(r.totals.budget)} · 집행 ${won(r.totals.executed)} · 잔액 ${won(r.totals.balance)}`,
    `○ 증빙 확인 금액 ${won(r.totals.evidenced)} · 증빙 없는 금액 ${won(r.totals.unevidenced)}`,
    ...(items.length > 0 ? ['□ 과목별', ...items, ...more] : []),
  ].join('\n');

  const review = r.review.filter((x) => x.severity !== 'info');
  out['향후 계획'] = [
    '□ 확인할 사항',
    ...(review.length === 0 ? ['○ 프로그램이 찾은 확인할 사항은 없습니다. 담당자가 증빙 원본을 확인합니다.'] : review.slice(0, SETTLEMENT_REPORT_MAX_REVIEW).map((x) => `○ ${x.message}`)),
    review.length > SETTLEMENT_REPORT_MAX_REVIEW ? `○ 그 밖의 ${review.length - SETTLEMENT_REPORT_MAX_REVIEW}건은 대사표 엑셀 참고` : null,
    r.unreadable.length > 0 ? `○ 금액을 읽지 못한 칸 ${r.unreadable.length}곳은 원자료에서 확인` : null,
  ].filter((l): l is string => l !== null).join('\n');
  return out;
}
