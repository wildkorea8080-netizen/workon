// src/lib/weekday-check.ts
// 날짜와 요일 맞대기(2026-12-13) — 아무것도 import하지 않는 잎 파일(화면도 쓴다).
//
// 오늘 날짜·달력을 시스템 프롬프트에 실어도(today-prompt.ts) 모델이 요일을 틀린다 — 기본 앱 '채용공고 작성·점검'을
// 실제 모델로 돌리자 '2027. 1. 5.(화) ~ 1. 16.(금)'(16일은 토요일). 공고·공문에 그대로 나가므로 답이 나온 뒤
// 프로그램이 맞대 본다. 답은 고치지 않는다(숫자 확인과 같다) — 틀린 곳과 실제 요일을 알린다.

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DAY = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 알리는 개수 상한 */
export const WEEKDAY_CHECK_MAX = 10;

export interface WeekdayMismatch {
  /** 답에 적힌 그대로('1. 16.(금)') */
  written: string;
  /** 맞대 본 해 — 날짜에 연도가 없으면 앞 글의 연도나 오늘에 가까운 해 */
  year: number;
  /** 그날의 실제 요일('토') */
  actual: string;
}

const W = '(월|화|수|목|금|토|일)(?:요일)?';
// 연도 있는 날짜 | 연도 없는 날짜 | 연도만('2027년') — 같은 자리에서는 앞 갈래가 먼저 맞는다
const PATTERN = new RegExp(
  [
    `(?<!\\d)((?:19|20)\\d{2})(?:년\\s*(\\d{1,2})월\\s*(\\d{1,2})일|\\.\\s*(\\d{1,2})\\.\\s*(\\d{1,2})\\.?|-(\\d{1,2})-(\\d{1,2}))\\s*\\(${W}\\)`,
    `(?<![\\d.])(\\d{1,2})(?:월\\s*(\\d{1,2})일|\\.\\s*(\\d{1,2})\\.)\\s*\\(${W}\\)`,
    `(?<!\\d)((?:19|20)\\d{2})년`,
  ].join('|'),
  'g'
);

function realDate(y: number, m: number, d: number): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t : null;
}

/** 오늘(한국 시간)에서 반년 안쪽에 드는 해 — 앞 글에 연도가 없을 때 */
function nearestYear(m: number, d: number, nowMs: number): number {
  const today = new Date(nowMs + KST_OFFSET_MS);
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  let best = today.getUTCFullYear();
  let gap = Infinity;
  for (const y of [best - 1, best, best + 1]) {
    const t = realDate(y, m, d);
    if (!t) continue;
    const g = Math.abs(t.getTime() - base);
    if (g < gap - DAY / 2) { gap = g; best = y; }
  }
  return best;
}

/** 답에서 날짜와 맞지 않는 요일을 찾는다(같은 글은 한 번, 10개까지) */
export function findWeekdayMismatches(text: string, nowMs: number = Date.now()): WeekdayMismatch[] {
  const found: WeekdayMismatch[] = [];
  const seen = new Set<string>();
  let lastYear: number | null = null;
  let lastMonth: number | null = null;
  for (const m of text.matchAll(PATTERN)) {
    if (found.length >= WEEKDAY_CHECK_MAX) break;
    let year: number;
    let month: number;
    let day: number;
    let weekday: string;
    if (m[1]) {
      year = Number(m[1]);
      month = Number(m[2] ?? m[4] ?? m[6]);
      day = Number(m[3] ?? m[5] ?? m[7]);
      weekday = m[8];
      lastYear = year;
      lastMonth = month;
    } else if (m[9]) {
      month = Number(m[9]);
      day = Number(m[10] ?? m[11]);
      weekday = m[12];
      year = lastYear === null
        ? nearestYear(month, day, nowMs)
        : lastMonth !== null && month < lastMonth ? lastYear + 1 : lastYear;
    } else {
      lastYear = Number(m[13]);
      lastMonth = null;
      continue;
    }
    const date = realDate(year, month, day);
    if (!date) continue;
    const actual = WEEKDAYS[date.getUTCDay()];
    if (actual === weekday) continue;
    const written = m[0].trim();
    const key = `${written}|${year}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ written, year, actual });
  }
  return found;
}

/** 말풍선·앱 결과 아래 안내 */
export function weekdayCheckNote(list: WeekdayMismatch[], tail = '직접 확인하세요'): string {
  const items = list.map((x) =>
    x.written.includes(String(x.year)) ? `${x.written}은 ${x.actual}요일` : `${x.written}은 ${x.year}년이면 ${x.actual}요일`
  );
  return `날짜와 맞지 않는 요일: ${items.join(' · ')} — ${tail}`;
}

/** 저장된 값(source_references.weekday_check)이나 done 페이로드를 다시 읽기 */
export function readWeekdayCheck(value: unknown): WeekdayMismatch[] {
  const list = value && typeof value === 'object' ? (value as { mismatches?: unknown }).mismatches : undefined;
  if (!Array.isArray(list)) return [];
  return list
    .filter((x): x is WeekdayMismatch => Boolean(x) && typeof x === 'object'
      && typeof (x as WeekdayMismatch).written === 'string'
      && typeof (x as WeekdayMismatch).year === 'number'
      && typeof (x as WeekdayMismatch).actual === 'string')
    .slice(0, WEEKDAY_CHECK_MAX);
}
