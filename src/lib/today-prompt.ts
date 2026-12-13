// src/lib/today-prompt.ts
// 오늘 날짜를 모델에게 알리기(2026-12-11) — 아무것도 import하지 않는 잎 파일.
//
// 시스템 프롬프트 어디에도 오늘 날짜가 없어, 모델이 '다음 주 금요일'·'3일 뒤'를 짐작으로 셈하고
// 입력에 없는 요일을 붙여 틀렸다(실제 모델: '2026년 12월 15일(월)' — 화요일). 공문·안내 메일에 그대로 나간다.
// 오늘 날짜(한국 시간)와 이번 달·다음 달 달력을 싣고, 그 밖 날짜에는 요일을 붙이지 말라고 이른다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 그 순간의 한국 날짜(연·월·일) */
function kstParts(nowMs: number): { y: number; m: number; d: number } {
  const t = new Date(nowMs + KST_OFFSET_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** 양력 날짜의 요일 글자('월'…) — 시간대와 상관없는 날짜 셈 */
export function weekdayOf(y: number, m: number, d: number): string {
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** 한 달 달력 한 줄 — '2026년 12월: 1(화) 2(수) …' */
export function monthCalendarLine(y: number, m: number): string {
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days: string[] = [];
  for (let d = 1; d <= last; d++) days.push(`${d}(${weekdayOf(y, m, d)})`);
  return `${y}년 ${m}월: ${days.join(' ')}`;
}

/** 'M월 D일(요)' — 날짜 셈은 UTC 자정 기준(시간대와 상관없음) */
function dayLabel(t: Date): string {
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${WEEKDAYS[t.getUTCDay()]})`;
}

/**
 * 이번 주·다음 주(월요일~일요일) — 2026-12-13 실제 모델: 일요일에 '이번 주 금요일까지'를 받아 오늘 날짜에 (금)을 붙였다.
 * 주의 범위를 적어 두고, '이번 주 ○요일'이 이미 지났으면 날짜를 지어내지 말고 확인을 청하게 한다
 */
export function weekRangeLine(y: number, m: number, d: number): string {
  const today = new Date(Date.UTC(y, m - 1, d));
  const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000);
  const at = (days: number) => new Date(monday.getTime() + days * 86_400_000);
  return `이번 주(월~일)는 ${dayLabel(at(0))}~${dayLabel(at(6))}, 다음 주는 ${dayLabel(at(7))}~${dayLabel(at(13))}입니다. '이번 주 ○요일'이 오늘보다 앞선 날이면 이미 지난 날이니 그 날짜를 쓰지 말고 [확인 필요]로 두어 직원에게 확인을 청하세요.`;
}

/** 시스템 프롬프트에 붙일 '오늘 날짜' 글 */
export function todayAddendum(now: Date | number = Date.now()): string {
  const { y, m, d } = kstParts(now instanceof Date ? now.getTime() : now);
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return [
    '[오늘 날짜]',
    `오늘은 ${y}년 ${m}월 ${d}일(${weekdayOf(y, m, d)})입니다(한국 시간). '이번 주'·'다음 달'·'3일 뒤' 같은 말은 이 날짜로 셈하세요.`,
    weekRangeLine(y, m, d),
    '날짜에 요일을 붙일 때는 질문·자료에 적힌 요일이나 아래 달력의 요일만 쓰세요. 달력에 없는 날짜는 요일을 붙이지 마세요.',
    monthCalendarLine(y, m),
    monthCalendarLine(next.y, next.m),
  ].join('\n');
}
