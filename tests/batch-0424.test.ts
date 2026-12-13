// 오늘 날짜 글에 이번 주·다음 주 범위(2026-12-13) — 일요일에 '이번 주 금요일까지'를 받은 실제 모델이 오늘 날짜에 (금)을 붙였다
import { describe, expect, it } from 'vitest';
import { todayAddendum, weekRangeLine } from '@/lib/today-prompt';

describe('이번 주·다음 주 범위', () => {
  it('일요일은 그 주의 끝(월요일부터)', () => {
    expect(weekRangeLine(2026, 12, 13)).toContain('이번 주(월~일)는 12월 7일(월)~12월 13일(일), 다음 주는 12월 14일(월)~12월 20일(일)');
  });
  it('월요일은 그 주의 처음', () => {
    expect(weekRangeLine(2026, 12, 14)).toContain('이번 주(월~일)는 12월 14일(월)~12월 20일(일)');
  });
  it('해·달을 넘는 주', () => {
    expect(weekRangeLine(2026, 12, 30)).toContain('12월 28일(월)~1월 3일(일), 다음 주는 1월 4일(월)~1월 10일(일)');
  });
  it('지난 요일은 확인을 청하라고 이른다', () => {
    expect(weekRangeLine(2026, 12, 13)).toContain('이미 지난 날이니 그 날짜를 쓰지 말고 [확인 필요]');
  });
  it('오늘 날짜 글의 셋째 줄(한국 시간으로 셈)', () => {
    // 2026-12-13 23:30 UTC = 12월 14일(월) 08:30 KST
    expect(todayAddendum(Date.parse('2026-12-13T23:30:00Z')).split('\n')[2]).toBe(weekRangeLine(2026, 12, 14));
  });
});
