import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { decodeTextFile } from '../src/lib/attachments/text-decode';
import { readAttachment } from '../src/lib/attachments/reader';

/**
 * 글 파일의 인코딩(2026-12-14 실제 엑셀 '유니코드 텍스트' 저장으로 찾음) — UTF-16 TXT가 깨진 글로 모델에 갔다.
 * 엑셀 'CSV(쉼표로 분리)'는 EUC-KR(CP949), 'CSV UTF-8'은 BOM 붙은 UTF-8, '유니코드 텍스트'·메모장 'UTF-16'은 UTF-16 LE.
 */
const SAMPLE = '구분,예산\r\n총무과,"1,200"\r\n';

function utf16le(s: string, bom = true): Buffer {
  const body = Buffer.from(s, 'utf16le');
  return bom ? Buffer.concat([Buffer.from([0xff, 0xfe]), body]) : body;
}
function utf16be(s: string): Buffer {
  const le = Buffer.from(s, 'utf16le');
  for (let i = 0; i < le.length; i += 2) [le[i], le[i + 1]] = [le[i + 1], le[i]];
  return Buffer.concat([Buffer.from([0xfe, 0xff]), le]);
}
/** '구분,예산\r\n총무과,"1,200"\r\n'의 CP949 바이트 */
const CP949 = Buffer.from('b1b8bad02cbfb9bbea0d0ac3d1b9abb0fa2c22312c323030220d0a', 'hex');

describe('글 파일 인코딩', () => {
  it('UTF-8(BOM 있든 없든)·UTF-16 LE/BE(BOM)·BOM 없는 UTF-16 LE·EUC-KR을 같은 글로 읽는다', () => {
    expect(new TextDecoder('euc-kr').decode(CP949)).toBe(SAMPLE);
    for (const bytes of [
      Buffer.from(SAMPLE, 'utf8'),
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(SAMPLE, 'utf8')]),
      utf16le(SAMPLE),
      utf16be(SAMPLE),
      utf16le(SAMPLE, false),
      CP949,
    ]) {
      expect(decodeTextFile(bytes)).toBe(SAMPLE);
    }
  });

  it('0 바이트가 없는 보통 글을 UTF-16으로 짐작하지 않는다', () => {
    expect(decodeTextFile(Buffer.from('예산 1,200천원', 'utf8'))).toBe('예산 1,200천원');
    expect(decodeTextFile(Buffer.from('ab', 'utf8'))).toBe('ab');
  });

  it('첨부 TXT·CSV 읽기가 UTF-16 파일을 깨지 않고 읽는다', async () => {
    const txt = await readAttachment(utf16le('보고\t1,200\r\n'), '메모.txt');
    expect(txt.text).toBe('보고\t1,200\r\n');
    const csv = await readAttachment(utf16le(SAMPLE), '예산.csv');
    expect(csv.tables[0].cells).toEqual([['구분', '예산'], ['총무과', '1,200']]);
    const ansi = await readAttachment(CP949, '예산.csv');
    expect(ansi.tables[0].cells).toEqual([['구분', '예산'], ['총무과', '1,200']]);
  });

  it('두 읽기가 같은 판정을 쓴다', () => {
    for (const f of ['src/lib/attachments/reader.ts', 'src/lib/attachments/tables-sheet.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src).toContain('decodeTextFile(bytes)');
      expect(src).not.toMatch(/new TextDecoder\('euc-kr'\)/);
    }
  });
});

describe('스캔 PDF 본문의 표', () => {
  it('NODA가 읽은 표를 글 뒤에 마크다운으로 잇는다 — 표만 있는 쪽도 본문이 비지 않는다', async () => {
    const { parsedToExtract } = await import('../src/lib/attachments/scan');
    const out = parsedToExtract({
      readable: true,
      reason: null,
      pages: 1,
      blocks: [{ type: 'table' }],
      tables: [{ id: 'x', n_rows: 2, n_cols: 2, cells: [{ r: 0, c: 0, text: '구분' }, { r: 0, c: 1, text: '예산' }, { r: 1, c: 0, text: '총무과' }, { r: 1, c: 1, text: '1,200' }] }],
    });
    expect(out.text).toBe('## 표 1\n| 구분 | 예산 |\n| --- | --- |\n| 총무과 | 1,200 |');
    const withText = parsedToExtract({ readable: true, reason: null, pages: 1, blocks: [{ text: '머리 글' }], tables: [] });
    expect(withText.text).toBe('머리 글');
  });
});

describe('업무 작업의 원문 대조가 표 칸 사이 | 를 넘는다', () => {
  it('항목·질문 인용(squash)과 FAQ 인용이 두 칸에 걸친 인용을 찾는다', async () => {
    const { squash } = await import('../src/lib/work/workflows/items/verify');
    const { verifyFaq } = await import('../src/lib/work/workflows/faq/verify');
    const src = '예산 현황\n\n| 구분 | 예산 |\n| --- | --- |\n| 총무과 | 1,200 |';
    expect(squash(src).includes(squash('총무과 1,200'))).toBe(true);
    const items = verifyFaq(
      JSON.stringify({ items: [{ question: '총무과 예산은?', answer: '1,200천원입니다.', sourceId: 's1', quote: '총무과 1,200', status: 'grounded' }] }),
      [{ id: 's1', name: '예산.hwpx', text: src }],
      5
    );
    expect(items).toHaveLength(1);
  });
});
