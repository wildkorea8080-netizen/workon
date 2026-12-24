import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { scanPii, piiBlockMessage } from '@/lib/pii-scan';

/**
 * 파일용 개인정보 검사기(2026-12-24, A1) — 올리는 파일의 글에서 주민·외국인등록번호·카드번호·휴대전화 번호 여럿을 찾는다.
 * 질문 필터(filter.ts)와 달리 긴 숫자·날짜·주소는 보지 않는다(예산표·규정이 막히지 않게).
 */
const kinds = (t: string) => scanPii(t).map((f) => `${f.kind}:${f.count}`);
// 검증 숫자가 맞는 시험용 번호(실제 사람의 것이 아님): 내국인 식으로 계산한 900101-1234568
const RRN = '900101-1234568';

describe('scanPii — 걸려야 하는 것', () => {
  it('하이픈·줄표·공백 한 칸으로 쓴 주민등록번호', () => {
    expect(kinds(`성명 홍길동 ${RRN}`)).toEqual(['resident_number:1']);
    expect(kinds('900101 - 1234567')).toEqual(['resident_number:1']);
    expect(kinds('900101 1234567')).toEqual(['resident_number:1']);
    expect(kinds('900101–1234567')).toEqual(['resident_number:1']);
  });
  it('붙여 쓴 13자리는 검증 숫자가 맞을 때만', () => {
    expect(kinds('9001011234568')).toEqual(['resident_number:1']);
    expect(kinds('9001011234567')).toEqual([]);
  });
  it('보이지 않는 글자를 끼워도', () => {
    expect(kinds('900101\u200B-1234567')).toEqual(['resident_number:1']);
  });
  it('카드번호 세 꼴(검증식 통과)', () => {
    for (const c of ['4111111111111111', '4111 1111 1111 1111', '4111-1111-1111-1111']) expect(kinds(c)).toEqual(['card_number:1']);
  });
  it('서로 다른 휴대전화 번호 3개', () => {
    expect(kinds('010-1111-2222, 01033334444, 010 5555 6666')).toEqual(['mobile_phone:3']);
  });
  it('같은 값은 한 번만 세고 종류는 정해진 순서', () => {
    expect(kinds(`4111111111111111 ${RRN} ${RRN}`)).toEqual(['resident_number:1', 'card_number:1']);
  });
});

describe('scanPii — 걸리면 안 되는 것', () => {
  it.each([
    ['연도 넷', '2023 2024 2025 2026'],
    ['금액 둘', '500000 1200000'],
    ['날짜가 아닌 여섯 자리', '991301-1234567'],
    ['뒤 첫 자리 9', '900101-9234567'],
    ['표의 이웃 칸(탭)', '900101\t1234567'],
    ['표의 이웃 칸(줄바꿈)', '900101\n1234567'],
    ['표의 이웃 칸(|)', '| 900101 | 1234567 |'],
    ['공백 두 칸', '900101  1234567'],
    ['검증식이 틀린 16자리', '4111111111111112'],
    ['발급사 첫 자리가 아닌 16자리', '1111111111111117'],
    ['17자리의 일부', '41111111111111110'],
    ['휴대전화 2개', '010-1111-2222 010-3333-4444'],
    ['같은 휴대전화 세 번', '010-1111-2222 01011112222 010 1111 2222'],
    ['사무실 번호', '02-123-4567 031-123-4567 070-1234-5678 1588-1234'],
    ['나라장터 공고번호', '20261112345-00'],
    ['빈 글', ''],
  ])('%s', (_name, text) => expect(scanPii(text)).toEqual([]));
});

describe('문구·크기·잎 파일', () => {
  it('종류와 건수만 싣고 값은 싣지 않는다', () => {
    const msg = piiBlockMessage(scanPii(`${RRN} 010-1111-2222 010-3333-4444 010-5555-6666`), '올리지 않았습니다');
    expect(msg).toBe('주민등록번호 꼴 1곳, 휴대전화 번호 3개가 있어 올리지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.');
    expect(msg).not.toContain('900101');
  });
  it('주민등록번호만이면 조사는 "이"', () => {
    expect(piiBlockMessage([{ kind: 'resident_number', count: 2 }], '붙이지 않았습니다')).toBe('주민등록번호 꼴 2곳이 있어 붙이지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.');
  });
  it('20만 자도 1초 안에', () => {
    const big = ('서울시강남구 1,234,567원 900101 ' + '0'.repeat(40) + '\n').repeat(3000).slice(0, 200_000);
    const t = Date.now();
    scanPii(big);
    expect(Date.now() - t).toBeLessThan(1000);
  });
  it('아무것도 가져오지 않는다', () => {
    expect(readFileSync('src/lib/pii-scan.ts', 'utf8')).not.toMatch(/^\s*import\s/m);
  });
});
