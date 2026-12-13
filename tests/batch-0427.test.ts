// DART 회사 이름 → 고유번호(2026-12-13) — 이름에서 고유번호를 찾는 길이 없어(기업개황도 고유번호가 필요) 특정 회사의 공시를 볼 수 없었다
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/config', async (orig) => ({ ...(await orig<typeof import('@/lib/config')>()), DART_API_KEY: 'test-key' }));

import { corpNameKey, dartConnector, findCorps, parseCorpCodeXml, type DartCorp } from '@/lib/connectors/dart';

const XML = `<?xml version="1.0" encoding="UTF-8"?><result>
<list><corp_code>00918444</corp_code><corp_name>카카오</corp_name><stock_code> </stock_code></list>
<list><corp_code>00258801</corp_code><corp_name>카카오</corp_name><stock_code>035720</stock_code></list>
<list><corp_code>00130949</corp_code><corp_name>카카오엠</corp_name><stock_code>016170</stock_code></list>
<list><corp_code>00999999</corp_code><corp_name>한국카카오연구</corp_name><stock_code> </stock_code></list>
<list><corp_code>00111111</corp_code><corp_name>A&amp;B 홀딩스</corp_name><stock_code> </stock_code></list>
</result>`;

afterEach(() => vi.unstubAllGlobals());

describe('고유번호 파일', () => {
  it('목록을 읽고 글자 참조를 푼다', () => {
    const list = parseCorpCodeXml(XML);
    expect(list).toHaveLength(5);
    expect(list[4]).toEqual({ code: '00111111', name: 'A&B 홀딩스', stock: '' });
  });
  it('이름 비교는 띄어쓰기·(주)·주식회사·대소문자 무시', () => {
    expect(corpNameKey('(주) 카카오')).toBe('카카오');
    expect(corpNameKey('주식회사 Kakao')).toBe('kakao');
  });
  it('같음 → 시작 → 포함, 같은 순위면 상장사 먼저', () => {
    const list = parseCorpCodeXml(XML);
    expect(findCorps(list, '㈜카카오', 10).map((c: DartCorp) => c.code)).toEqual(['00258801', '00918444', '00130949', '00999999']);
    expect(findCorps(list, '없는', 10)).toEqual([]);
    expect(findCorps(list, '  ', 10)).toEqual([]);
  });
});

describe('dart_find_company', () => {
  it('파일을 받아 한 번만 읽고 고유번호를 알려 준다', async () => {
    const zip = new JSZip();
    zip.file('CORPCODE.xml', XML);
    const body = await zip.generateAsync({ type: 'uint8array' });
    const fetchMock = vi.fn(async () => new Response(body, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await dartConnector.execute('dart_find_company', { name: '카카오', limit: 2 });
    expect(r.isError).toBeFalsy();
    expect(r.content).toContain('1. 카카오 — 고유번호(corp_code): 00258801 / 종목코드 035720');
    expect(r.content).toContain('2. 카카오 — 고유번호(corp_code): 00918444 / 비상장');
    await dartConnector.execute('dart_find_company', { name: '카카오엠' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('이름이 없으면 오류', async () => {
    const r = await dartConnector.execute('dart_find_company', { name: ' ' });
    expect(r.isError).toBe(true);
  });
  it('공시검색 설명이 이름 찾기 도구를 가리킨다', () => {
    const search = dartConnector.tools.find((t) => t.name === 'dart_search_disclosures')!;
    expect(search.description).toContain('dart_find_company');
  });
});
