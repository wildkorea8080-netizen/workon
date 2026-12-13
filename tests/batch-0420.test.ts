// 날짜와 요일 맞대기(2026-12-13) — 기본 앱 '채용공고 작성·점검'을 실제 모델로 돌리자 오늘 날짜·달력을 싣고도
// '2027. 1. 5.(화) ~ 1. 16.(금)'(16일은 토요일)으로 썼다. 지시문만으로는 막지 못해, 답이 나온 뒤 프로그램이 맞대 알린다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { findWeekdayMismatches, weekdayCheckNote } from '@/lib/weekday-check';

// 2026-12-13(일) 낮 한국 시간
const NOW = Date.UTC(2026, 11, 13, 3, 0, 0);

describe('findWeekdayMismatches', () => {
  it('실제 모델이 틀린 꼴 — 앞의 연도를 이어 받아 1. 16.(금)이 토요일임을 찾는다', () => {
    const found = findWeekdayMismatches('접수 기간: 2027. 1. 5.(화) ~ 1. 16.(금)', NOW);
    expect(found).toEqual([{ written: '1. 16.(금)', year: 2027, actual: '토' }]);
  });

  it('맞는 요일은 알리지 않는다 — 여러 꼴', () => {
    const text = [
      '2026년 12월 18일(금)까지', '2027. 1. 1.(금)', '2026-12-31(목)', '12월 17일(목)', '1월 14일 (목요일)',
      '2026. 12. 31.(목) ~ 1. 4.(월)',
    ].join('\n');
    expect(findWeekdayMismatches(text, NOW)).toEqual([]);
  });

  it('연도가 적힌 날짜는 그 연도로', () => {
    expect(findWeekdayMismatches('회신 기한: 2026년 12월 15일(월)', NOW)).toEqual([{ written: '2026년 12월 15일(월)', year: 2026, actual: '화' }]);
    expect(findWeekdayMismatches('2027-01-09(금)', NOW)).toEqual([{ written: '2027-01-09(금)', year: 2027, actual: '토' }]);
    expect(findWeekdayMismatches('2027. 1. 9.(금요일)', NOW)).toEqual([{ written: '2027. 1. 9.(금요일)', year: 2027, actual: '토' }]);
  });

  it('연도 없는 날짜 — 앞에 연도가 없으면 오늘에 가까운 쪽(지난 날은 다음 해)으로', () => {
    expect(findWeekdayMismatches('12월 19일(금) 오전', NOW)).toEqual([{ written: '12월 19일(금)', year: 2026, actual: '토' }]);
    expect(findWeekdayMismatches('1월 9일(금)까지 신청', NOW)).toEqual([{ written: '1월 9일(금)', year: 2027, actual: '토' }]);
  });

  it('앞의 연도 다음에 달이 거꾸로 가면 다음 해로 본다', () => {
    expect(findWeekdayMismatches('2026. 12. 31.(목) ~ 1. 4.(일)', NOW)).toEqual([{ written: '1. 4.(일)', year: 2027, actual: '월' }]);
  });

  it('날짜가 아닌 것은 건너뛴다 — 없는 날·괄호의 다른 말·소수·조항', () => {
    expect(findWeekdayMismatches('2027년 2월 30일(화) · 신설 시점(월) · 버전 3.5(목) · 제12조(목적) · 2.13.4(월)', NOW)).toEqual([]);
  });

  it('같은 틀린 날짜는 한 번만, 10개까지', () => {
    const many = Array.from({ length: 15 }, (_, i) => `2027. 1. ${i + 1}.(수)`).join(' ');
    const once = findWeekdayMismatches('2027. 1. 16.(금) 그리고 다시 2027. 1. 16.(금)', NOW);
    expect(once).toHaveLength(1);
    expect(findWeekdayMismatches(many, NOW).length).toBeLessThanOrEqual(10);
  });
});

describe('weekdayCheckNote', () => {
  it('무엇이 틀렸는지와 실제 요일', () => {
    const note = weekdayCheckNote([{ written: '1. 16.(금)', year: 2027, actual: '토' }]);
    expect(note).toContain('1. 16.(금)');
    expect(note).toContain('2027년이면 토요일');
    expect(note).toContain('직접 확인');
  });
});

describe('연결', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('대화 실행기가 답마다 맞대 저장·done에 싣고, 화면 둘이 보인다', () => {
    expect(read('src/lib/assistant/stream.ts')).toMatch(/findWeekdayMismatches\(result\.text/);
    expect(read('src/lib/assistant/stream.ts')).toMatch(/weekday_check/);
    expect(read('src/lib/assistant/persist.ts')).toMatch(/weekday_check/);
    expect(read('src/components/chat/ChatInterface.tsx')).toMatch(/weekday_check/);
    expect(read('src/components/chat/MessageBubble.tsx')).toMatch(/weekdayCheckNote/);
    expect(read('src/app/apps/run/page.tsx')).toMatch(/findWeekdayMismatches\(result\)/);
  });
  it('판정 파일은 아무것도 가져오지 않는다(화면도 씀)', () => {
    expect(read('src/lib/weekday-check.ts')).not.toMatch(/^import /m);
  });
});
