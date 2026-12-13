// 나라장터 입찰공고 검색(2026-12-13) — 실제 API로 기본 7일 검색이 늘 '없습니다'였던 것
// ① 조회 기간이 7일 이상이면 API가 07 '입력범위값 초과'를 다른 봉투로 돌려줬고, 그 봉투를 몰라 '결과 없음'으로 보았다
// ② API는 게시 시각 오름차순이라 첫 쪽이 가장 오래된 공고였다 — '최근'을 물어도 그 주의 첫 공고를 보였다
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/config', async (orig) => ({ ...(await orig<typeof import('@/lib/config')>()), G2B_API_KEY: 'test-key' }));

import { bidWindows, formatDateTime, g2bConnector } from '@/lib/connectors/g2b';

const row = (n: number) => ({ bidNtceNo: `R${n}`, bidNtceNm: `공고 ${n}`, bidNtceDt: `2026-12-${String(7 + Math.floor(n / 10)).padStart(2, '0')} 09:${String(n % 60).padStart(2, '0')}:00` });

afterEach(() => vi.unstubAllGlobals());

describe('조회 기간 창', () => {
  const now = new Date('2026-12-13T03:00:00Z'); // 한국 12월 13일 낮
  it('7일은 오늘 포함 7일(6일 23시간 59분) 한 창', () => {
    expect(bidWindows(7, now)).toEqual([{ bgn: '202612070000', end: '202612132359' }]);
  });
  it('30일은 7일씩 다섯 창, 최근 창부터, 마지막 창은 남은 이틀', () => {
    const w = bidWindows(30, now);
    expect(w).toHaveLength(5);
    expect(w[0]).toEqual({ bgn: '202612070000', end: '202612132359' });
    expect(w[1]).toEqual({ bgn: '202611300000', end: '202612062359' });
    expect(w[4]).toEqual({ bgn: '202611140000', end: '202611152359' });
  });
  it('한국 날짜로 셈한다(UTC 저녁 = 한국 다음 날)', () => {
    expect(bidWindows(1, new Date('2026-12-13T16:00:00Z'))).toEqual([{ bgn: '202612140000', end: '202612142359' }]);
  });
});

describe('검색', () => {
  it('입력 오류 봉투는 결과 없음이 아니라 오류', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ 'nkoneps.com.response.ResponseError': { header: { resultCode: '07', resultMsg: '입력범위값 초과 에러' } } }), { status: 200 })));
    const r = await g2bConnector.execute('g2b_search_bids', { keyword: '청소' });
    expect(r.isError).toBe(true);
    expect(r.content).toContain('나라장터 오류(07): 입력범위값 초과 에러');
  });
  it('전체가 넘치면 마지막 쪽(모자라면 그 앞 쪽)을 읽어 최근 게시 순으로', async () => {
    const all = Array.from({ length: 25 }, (_, i) => row(i)); // 오름차순
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url);
      calls.push(`${u.searchParams.get('pageNo')}/${u.searchParams.get('numOfRows')}`);
      expect(u.searchParams.get('inqryEndDt')!.endsWith('2359')).toBe(true);
      const size = Number(u.searchParams.get('numOfRows'));
      const page = Number(u.searchParams.get('pageNo'));
      const items = all.slice((page - 1) * size, page * size);
      return new Response(JSON.stringify({ response: { header: { resultCode: '00' }, body: { totalCount: all.length, items } } }), { status: 200 });
    }));
    const r = await g2bConnector.execute('g2b_search_bids', { keyword: '청소', limit: 10 });
    expect(r.isError).toBeFalsy();
    expect(calls).toEqual(['1/10', '3/10', '2/10']);
    expect(r.content).toContain('최근 10건 (최근 7일 전체 25건 중 최근 게시 순)');
    const names = [...r.content.matchAll(/\d+\. (공고 \d+)/g)].map((m) => m[1]);
    expect(names).toEqual(['공고 24', '공고 23', '공고 22', '공고 21', '공고 20', '공고 19', '공고 18', '공고 17', '공고 16', '공고 15']);
  });
  it('여러 창이면 최근 창에서 채우고 앞 창은 건수만', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url);
      calls.push(`${u.searchParams.get('inqryBgnDt')}:${u.searchParams.get('numOfRows')}`);
      const items = [row(1), row(2), row(3)];
      return new Response(JSON.stringify({ response: { header: { resultCode: '00' }, body: { totalCount: 3, items } } }), { status: 200 });
    }));
    const r = await g2bConnector.execute('g2b_search_bids', { limit: 3, days: 14 });
    expect(calls).toHaveLength(2);
    expect(calls[1].endsWith(':1')).toBe(true);
    expect(r.content).toContain('최근 3건 (최근 14일 전체 6건');
  });
});

describe('공고 날짜의 요일', () => {
  it('프로그램이 요일을 붙인다(두 꼴 모두)', () => {
    expect(formatDateTime('2026-12-18 10:00:00')).toBe('2026-12-18(금) 10:00');
    expect(formatDateTime('202612141200')).toBe('2026-12-14(월) 12:00');
    expect(formatDateTime(undefined)).toBe('-');
    expect(formatDateTime('미정')).toBe('미정');
  });
});
