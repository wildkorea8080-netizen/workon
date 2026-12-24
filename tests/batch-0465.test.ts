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
  it('붙여 쓴 번호 목록 — 모두 검증 숫자가 맞으면 건수대로', () => {
    // 내국인 식으로 검증 숫자를 맞춘 시험용 번호 셋
    expect(kinds('9001011234568\n8505052345674\n7712121456781')).toEqual(['resident_number:3']);
  });
  it('날짜로 시작하는 13자리 일련번호가 줄줄이 있으면(우연히 맞는 것이 절반 아래) 걸리지 않는다', () => {
    const serials = Array.from({ length: 10 }, (_, i) => `26011510000${String(i + 1).padStart(2, '0')}`);
    expect(serials.some((s) => kinds(s).length > 0)).toBe(true); // 하나씩 보면 우연히 맞는 것이 있다
    expect(kinds(serials.join('\n'))).toEqual([]);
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

// 실제 파일 — 첨부 읽개가 읽은 글에서 업무 파일이 잘못 막히지 않는지
describe('실제 업무 파일은 걸리지 않는다', () => {
  it('표준 양식 한글 파일 전부', async () => {
    const { readdirSync } = await import('fs');
    const { readAttachment } = await import('@/lib/attachments/reader');
    const files = readdirSync('assets/templates').filter((n) => n.endsWith('.hwpx'));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const extract = await readAttachment(readFileSync(`assets/templates/${name}`), name);
      expect(scanPii(extract.text), name).toEqual([]);
    }
  });
  it('예산표 엑셀 — 날짜 열 옆 금액 열, 13자리 관리번호, 16자리 사업 코드, 담당자 연락처 둘', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const { readAttachment } = await import('@/lib/attachments/reader');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('예산');
    ws.addRow(['접수일', '금액', '관리번호', '사업 코드', '담당', '연락처']);
    ws.addRow(['900101', 1234567, '2601151000001', '2026000000000001', '김주무관', '010-1111-2222']);
    ws.addRow(['260115', 2345678, '2601151000002', '2026000000000002', '이주무관', '010-3333-4444']);
    for (let i = 3; i <= 10; i++) ws.addRow(['260115', 1000000 + i, `26011510000${String(i).padStart(2, '0')}`, `20260000000000${String(i).padStart(2, '0')}`, '', '']);
    ws.addRow(['합계', 3580245, '', '', '', '02-123-4567']);
    const bytes = Buffer.from(await wb.xlsx.writeBuffer());
    const extract = await readAttachment(bytes, '2026 예산.xlsx');
    expect(extract.text).toContain('1234567');
    expect(scanPii(extract.text)).toEqual([]);
  });
});

// 전체 검토(2026-12-24)에서 찾은 것 — 코드·일련번호가 줄줄이 든 업무 파일이 막히지 않게, 전각 숫자로 피하지 못하게
describe('검토에서 찾은 것', () => {
  it('0으로 시작하는 예산 코드·붙여 쓴 옛 번호 꼴은 휴대전화가 아니다', () => {
    expect(kinds('0110101001 0110102001 0160103001')).toEqual([]);
    expect(kinds('01100000001 01100000002 01600000003')).toEqual([]);
    // 사이 글자가 서로 다르면 번호가 아니다
    expect(kinds('010-1111 2222, 010-3333 4444, 010-5555 6666')).toEqual([]);
    // 줄표로 쓴 옛 번호·붙여 쓴 010은 그대로 센다
    expect(kinds('011-222-3333 016-444-5555 01012345678')).toEqual(['mobile_phone:3']);
  });
  it('16자리 일련번호가 줄줄이 있으면(우연히 맞는 것이 절반 아래) 카드번호가 아니다', () => {
    const serials = Array.from({ length: 20 }, (_, i) => String(5000000000001000 + i));
    expect(serials.some((s) => kinds(s).length > 0)).toBe(true);
    expect(kinds(serials.join('\n'))).toEqual([]);
    // 줄표로 쓴 카드번호는 일련번호 사이에 있어도 잡는다
    expect(kinds(`${serials.join('\n')}\n4111-1111-1111-1111`)).toEqual(['card_number:1']);
  });
  it('날짜꼴 13자리가 여럿이면 둘 이상·절반 이상이 검증 숫자에 맞아야 주민등록번호', () => {
    expect(kinds('9001011234568 2601151000002')).toEqual([]);            // 하나만 맞음
    expect(kinds('9001011234568 8505052345674')).toEqual(['resident_number:2']);
    expect(kinds('9001011234568 8505052345674 2601151000002')).toEqual(['resident_number:2']); // 셋 중 둘이 맞음
  });
  it('전각 숫자·전각 줄표로 써도 잡는다', () => {
    expect(kinds('９００１０１-１２３４５６７')).toEqual(['resident_number:1']);
    expect(kinds('900101－1234567')).toEqual(['resident_number:1']);
    expect(kinds('４１１１ １１１１ １１１１ １１１１')).toEqual(['card_number:1']);
  });
});
