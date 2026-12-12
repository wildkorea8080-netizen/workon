// 오늘 날짜를 모델에게 알리기(2026-12-11) — 실제 모델이 입력에 없던 요일을 틀리게 붙였다('12월 15일(월)' — 화요일)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { monthCalendarLine, todayAddendum, weekdayOf } from '@/lib/today-prompt';

const read = (p: string) => readFileSync(p, 'utf8');

describe('오늘 날짜 글', () => {
  it('요일은 실제 달력과 같다', () => {
    expect(weekdayOf(2026, 12, 15)).toBe('화');
    expect(weekdayOf(2026, 12, 20)).toBe('일');
    expect(weekdayOf(2024, 2, 29)).toBe('목');
    for (let i = 0; i < 400; i++) {
      const t = new Date(Date.UTC(2026, 0, 1 + i));
      expect(weekdayOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())).toBe('일월화수목금토'[t.getUTCDay()]);
    }
  });

  it('한국 날짜로 — UTC로는 전날인 한국 새벽도 오늘', () => {
    const text = todayAddendum(Date.parse('2026-12-10T16:30:00Z')); // 한국 12-11 01:30
    expect(text).toContain('오늘은 2026년 12월 11일(금)입니다(한국 시간)');
  });

  it('이번 달·다음 달 달력(해 넘김), 달력 밖은 요일을 붙이지 말라고', () => {
    const text = todayAddendum(Date.parse('2026-12-11T03:00:00Z'));
    expect(text).toContain('2026년 12월: 1(화) 2(수)');
    expect(text).toContain('15(화)');
    expect(text).toContain('2026년 12월:');
    expect(text).toContain('2027년 1월: 1(금)');
    expect(text).toContain('달력에 없는 날짜는 요일을 붙이지 마세요');
    expect(monthCalendarLine(2026, 2).endsWith('28(토)')).toBe(true);
  });
});

describe('연결된 자리', () => {
  it('대화·앱·시민 상담·근거로 고쳐 쓰기·일괄 평가가 오늘 날짜를 싣는다', () => {
    for (const p of ['src/lib/assistant/prepare.ts', 'src/lib/public-ask/service.ts', 'src/lib/assistant/answer-revise.ts', 'src/lib/rag-eval-run.ts']) {
      expect(read(p)).toContain('todayAddendum()');
    }
  });
});
