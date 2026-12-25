// src/lib/report-outline.ts
// 긴 답을 '보고서 보기'로(2026-12-25) — 답 글(마크다운)에서 목차를 뽑는다. 아무것도 가져오지 않는 잎 파일.
//
// 제목 줄(`#`~`###`)만 본다. 코드 블록(``` ~~~) 안의 `#`은 제목이 아니다. 목차의 순서가 곧 화면의 제목 순서라,
// 보고서 보기는 그린 제목의 줄 번호로 이 목록의 차례를 찾아 자리 이름(id)을 붙인다(`reportHeadingId`) — 그리는 횟수를 세지 않는다
// (React가 같은 제목을 두 번 그려도 어긋나지 않게).

export interface OutlineItem {
  /** 1~3 — `#` 수 */
  level: 1 | 2 | 3;
  text: string;
  /** 답 글에서 이 제목이 있는 줄(1부터) — 화면이 그린 제목과 목차를 줄 번호로 맞댄다 */
  line: number;
}

/** 보고서 보기를 권하는 기준 — 제목이 셋 이상 */
export const REPORT_MIN_HEADINGS = 3;
export const REPORT_VIEW_BUTTON = '보고서 보기';
const MAX_ITEMS = 200;
const MAX_TEXT = 80;

/** 제목 글의 강조·링크·코드 기호를 뗀다(목차에는 글만) */
function plainHeading(raw: string): string {
  const text = raw
    .replace(/\s+#+\s*$/, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`|~~)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
}

export function reportOutline(markdown: string): OutlineItem[] {
  const out: OutlineItem[] = [];
  let fence: string | null = null;
  let lineNo = 0;
  for (const line of markdown.split(/\r?\n/)) {
    lineNo += 1;
    const mark = /^\s{0,3}(```+|~~~+)/.exec(line)?.[1];
    if (mark) {
      if (fence === null) fence = mark[0];
      else if (mark[0] === fence) fence = null;
      continue;
    }
    if (fence !== null) continue;
    const m = /^\s{0,3}(#{1,3})\s+(.+)$/.exec(line);
    if (!m) continue;
    const text = plainHeading(m[2]);
    if (!text) continue;
    out.push({ level: m[1].length as 1 | 2 | 3, text, line: lineNo });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

export function isReportLike(markdown: string): boolean {
  return reportOutline(markdown).length >= REPORT_MIN_HEADINGS;
}

/** n번째(0부터) 제목의 자리 이름 */
export const reportHeadingId = (index: number) => `report-h-${index}`;

/** 보고서 제목 — 첫 제목(없으면 정해 둔 글) */
export function reportTitle(outline: OutlineItem[]): string {
  return outline[0]?.text ?? REPORT_VIEW_BUTTON;
}
