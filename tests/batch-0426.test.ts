// 법령 별표(2026-12-13) — '공무원 여비 규정' 일비처럼 금액이 별표에만 있어 법령 조회 비서가 '별표 2에 따라'까지만 보고 답하지 못했다
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendixKey, lawAppendices, referencedAppendices, lawConnector } from '@/lib/connectors/law';

const LAW = {
  법령: {
    기본정보: { 법령명_한글: '공무원 여비 규정', 시행일자: '20261002' },
    조문: { 조문단위: [
      { 조문번호: '16', 조문여부: '조문', 조문제목: '일비·숙박비·식비의 지급', 조문내용: '제16조(일비·숙박비·식비의 지급) ① 국내 여행자의 일비는 별표 2에 따라 지급한다. 「공무원보수규정」 별표 12는 따로 본다.' },
      { 조문번호: '18', 조문여부: '조문', 조문내용: '제18조(근무지 내 국내 출장 시의 여비) ① 2만원을 지급한다.' },
    ] },
    별표: { 별표단위: [
      { 별표번호: '0002', 별표가지번호: '00', 별표구분: '별표', 별표제목: '국내 여비 지급표', 별표내용: [['■ [별표 2]   ', '│일비│25,000│   ']] },
      { 별표번호: '0012', 별표가지번호: '00', 별표구분: '별표', 별표제목: '다른 표', 별표내용: '열둘' },
      { 별표번호: '0001', 별표가지번호: '00', 별표구분: '서식', 별표제목: '서식', 별표내용: '서식 글' },
    ] },
  },
};

afterEach(() => vi.unstubAllGlobals());
const stub = () => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(LAW), { status: 200 })));

describe('별표 고르기', () => {
  it('번호 꼴', () => {
    expect(appendixKey('2')).toBe('2-0');
    expect(appendixKey('별표 2의3')).toBe('2-3');
    expect(appendixKey('둘')).toBeNull();
  });
  it('서식은 빼고 줄 끝 공백을 걷는다', () => {
    const list = lawAppendices(LAW.법령);
    expect(list.map((a) => a.label)).toEqual(['별표 2', '별표 12']);
    expect(list[0].text).toBe('[별표 2] 국내 여비 지급표\n■ [별표 2]\n│일비│25,000│');
  });
  it('조문이 가리키는 별표만(다른 법령의 「…」 별표는 뺀다)', () => {
    const list = lawAppendices(LAW.법령);
    expect(referencedAppendices('일비는 별표 2에 따라. 「공무원보수규정」 별표 12', list).map((a) => a.label)).toEqual(['별표 2']);
  });
});

describe('law_get_content', () => {
  it('조문 하나를 물으면 가리킨 별표를 함께 싣는다', async () => {
    stub();
    const r = await lawConnector.execute('law_get_content', { id: '1', type: '법령', article: '16' });
    expect(r.isError).toBeFalsy();
    expect(r.content).toContain('제16조');
    expect(r.content).toContain('│일비│25,000│');
    expect(r.content).not.toContain('열둘');
  });
  it('별표를 가리키지 않는 조문은 그대로', async () => {
    stub();
    const r = await lawConnector.execute('law_get_content', { id: '1', type: '법령', article: '18' });
    expect(r.content).not.toContain('[별표');
  });
  it('appendix로 별표만, 없는 번호는 있는 별표를 알린다', async () => {
    stub();
    const r = await lawConnector.execute('law_get_content', { id: '1', type: '법령', appendix: '2' });
    expect(r.content).toContain('[별표 2] 국내 여비 지급표');
    expect(r.content).not.toContain('제16조');
    const miss = await lawConnector.execute('law_get_content', { id: '1', type: '법령', appendix: '9' });
    expect(miss.isError).toBe(true);
    expect(miss.content).toContain('있는 별표: 별표 2, 별표 12');
  });
});
