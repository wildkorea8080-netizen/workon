// src/lib/work/workflows/report-summary.ts
/**
 * 보고서의 1쪽 요약(2026-12-05) — 카탈로그의 선택 산출물. 기관장 보고용 한 쪽.
 *
 * 모델을 다시 부르지 않고 **그 판의 칸에서 큰 항목 줄만 골라** 표준 보고서 양식에 담는다(발췌 요약):
 *  - 요약의 숫자가 언제나 본문과 같다(카탈로그 검증 규칙 '본문·표·요약 수치 일치') — 새 숫자·새 문장을 만들지 않는다
 *  - 판마다 파일을 만들 때 같이 만들어, 직원이 본문을 고치면 요약도 그 판으로 다시 나온다(낡은 요약이 남지 않는다)
 * 큰 항목 줄 = □·■·Ⅰ.·1.·가. 같은 상위 표시로 시작하는 줄. 없으면 ○·- 같은 하위 글머리가 아닌 줄, 그것도 없으면 앞 줄들.
 */
export const SUMMARY_OUTPUT_KEY = 'summary';
export const SUMMARY_TITLE_SUFFIX = ' (1쪽 요약)';
export const SUMMARY_LINE_CHARS = 110;
export const SUMMARY_TOTAL_CHARS = 1400;

const META_LABELS = ['제목', '작성일', '작성부서'] as const;
const BODY_LABELS = ['개요', '추진 경과', '주요 내용', '향후 계획', '건의 사항'] as const;

const HEAD = /^\s*(□|■|◆|◇|▶|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.|\d{1,2}\.\s|[가-하]\.\s)/;
const SUB = /^\s*(○|●|◦|∘|ㅇ|-|–|·|\*|\(\d{1,2}\)|\d{1,2}\)|[가-하]\)|\([가-하]\))/;

function cutLine(line: string, max = SUMMARY_LINE_CHARS): string {
  const chars = [...line];
  return chars.length <= max ? line : `${chars.slice(0, max - 1).join('')}…`;
}

/** 한 칸의 글에서 큰 항목 줄을 max개까지 */
export function headlineLines(text: string, max: number): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const heads = lines.filter((l) => HEAD.test(l));
  let picked = heads.length > 0 ? heads : lines.filter((l) => !SUB.test(l));
  if (picked.length === 0) picked = lines;
  return picked.slice(0, max).map((l) => cutLine(l));
}

/** 판의 칸(이름·값) → 요약 양식의 칸 값. 표준 보고서 칸 이름이 없으면(기관 양식) 본문 칸을 모아 '주요 내용'으로 */
export function summaryValues(fields: readonly { label: string; value: string }[]): Record<string, string> {
  const byLabel = new Map<string, string>();
  for (const f of fields) {
    const v = (f.value ?? '').trim();
    if (v && !byLabel.has(f.label)) byLabel.set(f.label, v);
  }
  const out: Record<string, string> = {};
  const title = byLabel.get('제목');
  out['제목'] = `${title ?? '보고서'}${SUMMARY_TITLE_SUFFIX}`;
  for (const l of META_LABELS.slice(1)) if (byLabel.has(l)) out[l] = byLabel.get(l)!;

  const sections: [string, string][] = BODY_LABELS.filter((l) => byLabel.has(l)).map((l) => [l, byLabel.get(l)!]);
  if (sections.length === 0) {
    // 기관 양식 — 칸 이름이 달라 제목·날짜·부서를 뺀 나머지 칸을 모은다
    const rest = fields.filter((f) => !(META_LABELS as readonly string[]).includes(f.label) && (f.value ?? '').trim());
    if (rest.length > 0) sections.push(['주요 내용', rest.map((f) => f.value).join('\n')]);
  }
  // 한 쪽에 들게 — 칸마다 줄 수를 4 → 3 → 2로 줄여 전체 글자 수 안에
  for (const max of [4, 3, 2]) {
    const picked = sections.map(([l, text]) => [l, headlineLines(text, max).join('\n')] as const);
    const total = picked.reduce((n, [, t]) => n + [...t].length, 0);
    if (total <= SUMMARY_TOTAL_CHARS || max === 2) {
      for (const [l, t] of picked) out[l] = t;
      break;
    }
  }
  return out;
}
