import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { readAttachment } from '../src/lib/attachments/reader';
import { joinPdfItems } from '../src/lib/attachments/pdf-text';
import { readDocxHtml } from '../src/lib/attachments/tables-docx';
import { extractTextFromHwp } from '../src/lib/hwp';
import { buildHwpx, para } from './fixtures/hwpx';
import { buildDocx, wp } from './fixtures/docx';

/**
 * 실제 프로그램(한글 2018·엑셀·파워포인트·워드)이 만든 파일을 첨부 읽기에 넣어 보다 찾은 넷(2026-12-14):
 * ① 엑셀 수식 결과가 0이면 비고 '계산 결과가 저장돼 있지 않음'(exceljs가 값 사본에서 0·false·빈 글 결과를 뺀다)
 * ② 한글로 만든 PDF 표에서 이웃 칸 숫자가 붙음('1,200300')
 * ③ HWPX 본문에서 표 칸 글이 한 줄씩 흩어짐(HWP 5.0은 마크다운 표)
 * ④ 워드 표가 표로 하나도 나오지 않고 본문에서도 칸 글이 흩어짐
 */

describe('엑셀 수식 결과 0', () => {
  async function xlsxWithFormulaValue(v: string | null): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('예산');
    ws.addRow(['구분', '증감']);
    ws.addRow(['총무과', 5]);
    ws.addRow(['기획과', -5]);
    ws.getCell('B4').value = { formula: 'SUM(B2:B3)', result: 7 } as ExcelJS.CellFormulaValue;
    ws.getCell('A4').value = '합계';
    const raw = Buffer.from(await wb.xlsx.writeBuffer());
    // 엑셀이 저장한 꼴로 결과 칸을 바꾼다(exceljs는 결과 0을 쓰지 않으므로 직접)
    const zip = await JSZip.loadAsync(raw);
    const name = Object.keys(zip.files).find((n) => /worksheets\/sheet1\.xml$/.test(n))!;
    const xml = await zip.file(name)!.async('string');
    const next = xml.replace(/<v>7<\/v>/, v === null ? '' : `<v>${v}</v>`);
    expect(next).not.toBe(xml);
    zip.file(name, next);
    return Buffer.from(await zip.generateAsync({ type: 'nodebuffer' }));
  }

  it('저장된 결과 0은 0으로 읽고 경고하지 않는다', async () => {
    const ex = await readAttachment(await xlsxWithFormulaValue('0'), 'a.xlsx');
    expect(ex.tables[0].cells[3]).toEqual(['합계', 0]);
    expect(ex.warnings.join(' ')).not.toContain('계산 결과가 저장돼 있지 않아');
  });

  it('결과가 정말 없는 수식은 예전처럼 비우고 경고한다', async () => {
    const ex = await readAttachment(await xlsxWithFormulaValue(null), 'a.xlsx');
    expect(ex.tables[0].cells[3][1] ?? null).toBeNull();
    expect(ex.warnings.join(' ')).toContain('수식 칸 1개는 계산 결과가 저장돼 있지 않아');
  });
});

describe('PDF 같은 줄 조각 띄어 쓰기', () => {
  const item = (str: string, x: number, y: number, width: number, size = 10) => ({ str, transform: [size, 0, 0, size, x, y], width });

  it('칸 사이 틈은 띄우고 낱말 안 조각은 붙인다', () => {
    const text = joinPdfItems([
      item('(', 85, 680, 3.7),
      item('단위', 88.8, 680, 20),
      item(': 천원)', 108.8, 680, 30),
      item('1,200', 117.8, 619.5, 26.3),
      item('300', 148.4, 619.5, 17.2),
      item('-', 172.3, 619.5, 6.2),
    ]);
    expect(text).toBe('(단위: 천원)\n1,200 300 -');
  });

  it('이미 공백이 있으면 겹쳐 넣지 않고, 폭을 모르면 예전처럼 붙인다', () => {
    expect(joinPdfItems([item('총무과와 ', 85, 700, 43.3), item('기획과', 140, 700, 30)])).toBe('총무과와 기획과');
    expect(joinPdfItems([{ str: 'A', transform: [10, 0, 0, 10, 0, 5] }, { str: 'B', transform: [10, 0, 0, 10, 50, 5] }])).toBe('AB');
  });

  it('PDF 읽기가 이 잇기를 쓴다', () => {
    const src = readFileSync('src/lib/attachments/reader.ts', 'utf8');
    expect(src).toMatch(/joinPdfItems\(c\.items\)/);
    expect(src).toMatch(/pdfParse as .*\)\(bytes, \{ pagerender \}\)/);
  });
});

/** 한글 2018이 저장하는 꼴의 표(칸 주소·병합) */
function hwpxTable(): string {
  const tc = (text: string, col: number, row: number, colSpan = 1, rowSpan = 1) =>
    `<hp:tc><hp:subList>${para(text, '7')}</hp:subList><hp:cellAddr colAddr="${col}" rowAddr="${row}"/><hp:cellSpan colSpan="${colSpan}" rowSpan="${rowSpan}"/></hp:tc>`;
  const rows = [
    tc('구분', 0, 0, 1, 2) + tc('예산', 1, 0, 2, 1) + tc('비고', 3, 0, 1, 2),
    tc('본예산', 1, 1) + tc('추경', 2, 1),
    tc('총무과', 0, 2) + tc('1,200', 1, 2) + tc('300', 2, 2) + tc('a|b', 3, 2),
  ];
  return `<hp:p id="2" paraPrIDRef="0" styleIDRef="0"><hp:run charPrIDRef="0"><hp:tbl id="9" rowCnt="3" colCnt="4">${rows.map((r) => `<hp:tr>${r}</hp:tr>`).join('')}</hp:tbl></hp:run></hp:p>`;
}

describe('HWPX 본문의 표', () => {
  it('HWP 5.0처럼 마크다운 표로 제자리에 둔다(병합 나머지는 빈칸, | 는 이스케이프)', async () => {
    const text = await extractTextFromHwp(await buildHwpx(para('(단위: 천원)') + hwpxTable() + para('끝 문단')), 'a.hwpx');
    expect(text).toContain(
      ['| 구분 | 예산 |  | 비고 |', '| --- | --- | --- | --- |', '|  | 본예산 | 추경 |  |', '| 총무과 | 1,200 | 300 | a\\|b |'].join('\n')
    );
    expect(text.indexOf('(단위: 천원)')).toBeLessThan(text.indexOf('| 구분'));
    expect(text.indexOf('| 총무과')).toBeLessThan(text.indexOf('끝 문단'));
  });

  it('칸 주소가 없거나 크기가 이상한 표는 예전처럼 칸 글을 잇는다', async () => {
    const noAddr = `<hp:p id="2"><hp:run><hp:tbl rowCnt="1" colCnt="2"><hp:tr><hp:tc><hp:subList>${para('가')}</hp:subList></hp:tc><hp:tc><hp:subList>${para('나')}</hp:subList></hp:tc></hp:tr></hp:tbl></hp:run></hp:p>`;
    const text = await extractTextFromHwp(await buildHwpx(noAddr), 'a.hwpx');
    expect(text).not.toContain('|');
    expect(text).toContain('가');
    expect(text).toContain('나');
  });

  it('첨부 읽기의 계산용 표는 그대로다', async () => {
    const ex = await readAttachment(await buildHwpx(para('(단위: 천원)') + hwpxTable()), 'a.hwpx');
    expect(ex.tables).toHaveLength(1);
    expect(ex.tables[0].caption).toBe('(단위: 천원)');
    expect(ex.tables[0].columns).toEqual(['구분', '예산 / 본예산', '예산 / 추경', '비고']);
  });
});

/** 워드가 저장하는 꼴의 병합 표 — 가로는 gridSpan, 세로는 vMerge */
function docxMergedTable(): string {
  const tc = (text: string, pr = '') => `<w:tc><w:tcPr>${pr}</w:tcPr>${wp(text)}</w:tc>`;
  const rows = [
    tc('구분', '<w:vMerge w:val="restart"/>') + tc('예산', '<w:gridSpan w:val="2"/>') + tc('비고', '<w:vMerge w:val="restart"/>'),
    tc('', '<w:vMerge/>') + tc('본예산') + tc('추경') + tc('', '<w:vMerge/>'),
    tc('총무과') + tc('1,200') + tc('300') + tc('R&amp;D'),
    tc('기획과') + tc('2,500') + tc('△100') + tc('감액'),
  ];
  return `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/><w:gridCol/><w:gridCol/></w:tblGrid>${rows.map((r) => `<w:tr>${r}</w:tr>`).join('')}</w:tbl>`;
}

describe('워드 표', () => {
  it('계산용 표(병합·캡션·열 이름)와 본문 마크다운 표를 낸다', async () => {
    const bytes = await buildDocx(wp('2026년 예산') + wp('(단위: 천원)') + docxMergedTable() + wp('향후 계획'));
    const ex = await readAttachment(bytes, 'a.docx');
    expect(ex.tables).toHaveLength(1);
    const t = ex.tables[0];
    expect(t.caption).toBe('(단위: 천원)');
    expect(t.columns).toEqual(['구분', '예산 / 본예산', '예산 / 추경', '비고']);
    expect(t.cells[2]).toEqual(['총무과', '1,200', '300', 'R&D']);
    expect(t.merges).toEqual(
      expect.arrayContaining([
        { row: 0, col: 0, rows: 2, cols: 1 },
        { row: 0, col: 1, rows: 1, cols: 2 },
        { row: 0, col: 3, rows: 2, cols: 1 },
      ])
    );
    expect(ex.text).toContain('2026년 예산\n\n(단위: 천원)\n\n| 구분 | 예산 |  | 비고 |');
    expect(ex.text).toContain('| 기획과 | 2,500 | △100 | 감액 |\n\n향후 계획');
  });

  it('목록·줄바꿈·표 안의 표·글자 참조를 다룬다', () => {
    const r = readDocxHtml(
      '<ul><li>첫째 &lt;항목&gt;</li><li>둘째</li></ul><p>가<br />나</p>' +
        '<table><tr><td><p>바깥</p><table><tr><td>안1</td><td>안2</td></tr></table></td><td>값</td></tr></table>'
    );
    expect(r.text).toContain('- 첫째 <항목>\n\n- 둘째\n\n가\n나');
    expect(r.tables).toHaveLength(1);
    expect(r.tables[0].cells[0][0]).toBe('바깥\n안1 안2');
    expect(r.tables[0].cells[0][1]).toBe('값');
  });

  it('표 바로 뒤 표는 앞 표의 캡션을 물려받지 않는다', () => {
    const r = readDocxHtml('<p>(단위: 원)</p><table><tr><td>a</td><td>b</td></tr></table><table><tr><td>c</td><td>d</td></tr></table>');
    expect(r.tables[0].caption).toBe('(단위: 원)');
    expect(r.tables[1].caption).toBeUndefined();
  });
});
