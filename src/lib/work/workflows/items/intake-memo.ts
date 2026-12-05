// src/lib/work/workflows/items/intake-memo.ts
import { FLAG_LABEL, type ExtractedItem } from './verify';
import type { NewReviewItem } from '../../store/types';

/**
 * 접수 검토 메모(2026-12-06) — 접수공문 처리의 선택 산출물(HWPX). 모델을 부르지 않고 **판에 저장된 요청 항목**(원문 인용·확인 표시 그대로)을
 * 표준 보고서 양식에 옮긴다 — 처리표 엑셀과 같은 값. 담당 부서는 후보일 뿐 배부가 아니라고 밝힌다(카탈로그 scopeNote).
 */
export const INTAKE_MEMO_KEY = 'intakeMemo';
export const INTAKE_MEMO_MAX_ITEMS = 15;
export const INTAKE_MEMO_MAX_REVIEW = 10;
const QUOTE_CHARS = 80;

export interface IntakeMemoContent {
  items: ExtractedItem[];
  meta: Record<string, string>;
  extra: { label: string; values: Record<string, string> }[] | null;
  review: Pick<NewReviewItem, 'severity' | 'message'>[];
}

function cut(s: string, max: number): string {
  const one = s.replace(/\s+/g, ' ').trim();
  const chars = [...one];
  return chars.length <= max ? one : `${chars.slice(0, max - 1).join('')}…`;
}

export function intakeMemoValues(input: {
  title: string;
  receivedOn: string;
  content: IntakeMemoContent;
  departmentName: string | null;
  today: string;
}): Record<string, string> {
  const { content: c } = input;
  // 작업 제목이 이미 '…접수'로 끝나면 '접수 접수 검토 메모'가 되지 않게
  const title = input.title.trim();
  const out: Record<string, string> = { 제목: /접수\s*$/.test(title) ? `${title} 검토 메모` : `${title} 접수 검토 메모`, 작성일: input.today };
  if (input.departmentName) out['작성부서'] = input.departmentName;

  const counts = new Map<string, number>();
  for (const it of c.items) counts.set(it.type, (counts.get(it.type) ?? 0) + 1);
  out['개요'] = [
    c.meta.sender ? `○ 발신 기관: ${c.meta.sender}` : null,
    c.meta.docNumber ? `○ 문서번호: ${c.meta.docNumber}` : null,
    input.receivedOn ? `○ 접수일: ${input.receivedOn}` : null,
    `○ 요청 항목 ${c.items.length}건${counts.size ? `(${[...counts].map(([t, n]) => `${t} ${n}`).join('·')})` : ''}`,
    '○ 공문에 적힌 값만 옮겼습니다. 담당 부서는 업무분장표로 찾은 후보이며 배부는 담당자가 정합니다.',
  ].filter((l): l is string => l !== null).join('\n');

  const lines: string[] = [];
  for (const it of c.items.slice(0, INTAKE_MEMO_MAX_ITEMS)) {
    const v = it.values;
    lines.push(`□ ${it.id} [${it.type}] ${cut(v.request || '(요청 내용 없음)', 100)}`);
    const facts = [
      v.deliverable ? `제출물 ${cut(v.deliverable, 60)}` : null,
      v.period ? `대상 기간 ${cut(v.period, 40)}` : null,
      v.due ? `기한 ${cut(v.due, 40)}` : null,
      v.method ? `제출 방법 ${cut(v.method, 60)}` : null,
    ].filter((f): f is string => f !== null);
    if (facts.length) lines.push(`○ ${facts.join(' · ')}`);
    const candidates = (c.extra ?? []).map((e) => (e.values[it.id] ? `${e.label} ${e.values[it.id]}` : null)).filter((x): x is string => x !== null);
    if (candidates.length) lines.push(`○ ${candidates.join(' · ')}`);
    if (it.quote) lines.push(`○ 원문: "${cut(it.quote, QUOTE_CHARS)}"${it.sourceName ? ` (${cut(it.sourceName, 40)})` : ''}`);
    if (it.flags.length) lines.push(`○ 확인 필요: ${it.flags.map((f) => FLAG_LABEL[f]).join(', ')}`);
  }
  if (c.items.length > INTAKE_MEMO_MAX_ITEMS) lines.push(`○ 그 밖의 ${c.items.length - INTAKE_MEMO_MAX_ITEMS}건은 요청사항·처리표 엑셀 참고`);
  out['주요 내용'] = lines.length ? lines.join('\n') : '○ 요청 항목을 찾지 못했습니다. 공문 원문을 확인하세요.';

  // 기한 순 — 날짜로 적힌 기한만 앞에(상대 기한은 원문 그대로 뒤에)
  const dated = c.items.filter((i) => i.values.due).sort((a, b) => (a.values.due < b.values.due ? -1 : a.values.due > b.values.due ? 1 : 0));
  out['추진 경과'] = dated.length
    ? ['□ 기한 순', ...dated.slice(0, INTAKE_MEMO_MAX_ITEMS).map((i) => `○ ${cut(i.values.due, 40)} — ${i.id} ${cut(i.values.deliverable || i.values.request || '', 60)}`)].join('\n')
    : '';

  const review = c.review.filter((r) => r.severity !== 'info');
  out['향후 계획'] = [
    '□ 확인할 사항',
    ...(review.length === 0 ? ['○ 프로그램이 찾은 확인할 사항은 없습니다. 담당자가 공문 원문을 확인합니다.'] : review.slice(0, INTAKE_MEMO_MAX_REVIEW).map((r) => `○ ${r.message}`)),
    review.length > INTAKE_MEMO_MAX_REVIEW ? `○ 그 밖의 ${review.length - INTAKE_MEMO_MAX_REVIEW}건은 처리표 엑셀의 확인 사항 참고` : null,
  ].filter((l): l is string => l !== null).join('\n');
  return out;
}
