// src/lib/adoption-report-hwpx.ts
// 월별 도입 현황 보고서를 한글(HWPX) 파일로(2026-12-25). 화면·CSV와 같은 줄(adoptionRows)을 표준 보고서 양식에 표로 넣는다.
//
// - 숫자는 화면과 같은 표기(formatAdoptionValue·formatAdoptionChange)다. 모델을 부르지 않는다.
// - 표는 둘: 숫자 표(구분·지표·이번 달·전월·전월 대비)와 읽는 법 표 — 정의 없이 숫자만 나가면 잘못 읽힌다('자기 신고'는 측정값이 아니다).
// - 양식·표 넣기·패키지 검사는 신구대비표(edition-compare-hwpx.ts)와 같은 길이다.

import { fillHwpx } from '@/lib/doc-fill/hwpx';
import { insertHwpxTables, tableMarker, type HwpxTable } from '@/lib/doc-fill/hwpx-table';
import { checkPackage } from '@/lib/work/documents/package-check';
import { kstStamp } from '@/lib/xlsx-export';
import { findBuiltinTemplate, loadBuiltinTemplate } from '@/lib/builtin-templates';
import { reportWithoutUnusedHeadings } from '@/lib/edition-compare-hwpx';
import { formatAdoptionChange, formatAdoptionValue, type AdoptionRow } from '@/lib/adoption-report';

export interface AdoptionReportHwpxInput {
  month: string;
  previous: string;
  rows: AdoptionRow[];
  /** 센 부서 수(보고서를 만든 관리자의 관리 범위) */
  departments: number;
  /** 아직 끝나지 않은 달 */
  partial: boolean;
  organizationName: string | null;
  createdAt: Date;
}

/** '2026-03' → '2026년 3월' */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `${y}년 ${Number(m)}월`;
}

export function adoptionHwpxHeaders(month: string): Record<string, string> {
  return {
    'Content-Type': 'application/hwp+zip',
    'Content-Disposition': `attachment; filename="adoption-report.hwpx"; filename*=UTF-8''${encodeURIComponent(`도입현황-${month}.hwpx`)}`,
    'Cache-Control': 'no-store',
  };
}

const valueOf = (rows: AdoptionRow[], key: string) => {
  const r = rows.find((x) => x.key === key);
  return r ? formatAdoptionValue(r.unit, r.value) : null;
};

/** 표준 보고서 양식 바이트(template)에 도입 현황을 채운다 */
export async function buildAdoptionReportHwpx(template: Buffer, input: AdoptionReportHwpxInput): Promise<Buffer> {
  const base = await reportWithoutUnusedHeadings(template);
  const { rows } = input;

  const headline = [
    valueOf(rows, 'active_users') && `AI를 쓴 직원 ${valueOf(rows, 'active_users')}(등록 ${valueOf(rows, 'registered_users')} 중 ${valueOf(rows, 'adoption_rate')})`,
    valueOf(rows, 'chat_messages') && `질문 ${valueOf(rows, 'chat_messages')}`,
    valueOf(rows, 'staff_ask_answers') && `직원 바로 묻기 답변 ${valueOf(rows, 'staff_ask_answers')}`,
    valueOf(rows, 'cost_krw') && `AI 사용 금액 ${valueOf(rows, 'cost_krw')}`,
  ].filter((x): x is string => Boolean(x));
  const overview = [
    `대상 기간: ${monthLabel(input.month)}(한국 시간) · 비교: ${monthLabel(input.previous)}`,
    `범위: 부서 ${input.departments.toLocaleString('ko-KR')}곳(보고서를 만든 관리자의 관리 범위)`,
    ...(input.partial ? ['이 달은 아직 끝나지 않았습니다 — 만든 때까지의 숫자입니다.'] : []),
    ...(headline.length ? [`요약: ${headline.join(' · ')}`] : []),
    "기록된 숫자만 실었습니다. '자기 신고' 줄은 직원이 스스로 고른 값이고 측정하거나 추정한 시간이 아닙니다.",
  ];

  const numbers: HwpxTable = {
    // 구분은 묶음의 첫 줄에만 적는다(화면의 묶음 머리와 같다). 전월 칸은 달만 — '전월 대비'가 옆에 있다
    header: ['구분', '지표', input.month, input.previous, '전월 대비'],
    rows: rows.map((r, i) => [i > 0 && rows[i - 1].group === r.group ? '' : r.group, r.label, formatAdoptionValue(r.unit, r.value), formatAdoptionValue(r.unit, r.previous), formatAdoptionChange(r)]),
    align: ['left', 'left', 'right', 'right', 'right'],
    widths: [16, 30, 18, 18, 18],
  };
  const notes: HwpxTable = {
    header: ['지표', '읽는 법'],
    rows: rows.map((r) => [r.label, r.note]),
    align: ['left', 'left'],
    widths: [30, 70],
  };
  const tables = [numbers, notes];
  const bodyText = ['읽는 법 — 숫자가 무엇을 세는지, 무엇은 아닌지'];
  const body = [tableMarker(0), bodyText[0], tableMarker(1)];

  const title = `AI 도입 현황 — ${monthLabel(input.month)}`;
  const values = new Map([
    ['제목', title],
    ['작성일', `만든 때: ${kstStamp(input.createdAt)} (KST)`],
    ['작성부서', input.organizationName?.trim() ?? ''],
    ['개요', overview.join('\n')],
    ['주요 내용', body.join('\n')],
  ]);
  const filled = await fillHwpx(base, values);
  const bytes = await insertHwpxTables(filled.bytes, tables);

  // 넣은 글이 다 들어갔는지(표 칸 글 포함) — 패키지 검사가 못 찾으면 만들지 않는다
  const cellLines = tables.flatMap((t) => [t.header, ...t.rows].flat()).map((c) => c.trim()).filter(Boolean);
  const checked = await checkPackage(bytes, { format: 'hwpx', values: [title, ...overview, ...bodyText, ...cellLines] });
  if (!checked.valid) throw new Error('한글 파일 구조 검증을 통과하지 못했습니다.');
  return bytes;
}

/** 라우트용 — 표준 보고서 양식을 읽어 만든다. 양식 파일이 없으면 503, 그 밖의 실패는 던진다 */
export async function adoptionReportHwpxFile(
  input: AdoptionReportHwpxInput,
  loadTemplate: () => Promise<Buffer | null> = () => loadBuiltinTemplate(findBuiltinTemplate('builtin:report')!)
): Promise<{ ok: true; bytes: Buffer } | { ok: false; status: number; message: string }> {
  const template = await loadTemplate();
  if (!template) return { ok: false, status: 503, message: '기본 한글 양식이 준비되지 않았습니다.' };
  return { ok: true, bytes: await buildAdoptionReportHwpx(template, input) };
}
