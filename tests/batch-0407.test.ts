import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { readAttachment } from '@/lib/attachments/reader';
import { readCsvTables } from '@/lib/attachments/tables-sheet';
import { aggregateCollection, columnLetters, sourceCellAddress } from '@/lib/work/workflows/collection/aggregate';

/**
 * 자료 취합의 원본 칸 주소(2026-12-06) — '원본 대응' 시트가 추출 표의 행 번호만 적어, 직원이 원본 엑셀에서 그 값을 찾으려면
 * 제목 줄·빈 줄을 세어 가며 짐작해야 했다. 엑셀·CSV 표는 원래 자리(origin)를 남기고, 취합이 '예산!C5'처럼 적는다.
 */
async function workbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('부서 예산');
  ws.getCell('B1').value = '2026년 1분기 실적';
  // 두 줄 띄우고 표 — B4부터
  ws.getCell('B4').value = '부서';
  ws.getCell('C4').value = '예산액';
  ws.getCell('D4').value = '집행액';
  ws.getCell('B5').value = '기획팀';
  ws.getCell('C5').value = 1000;
  ws.getCell('D5').value = 400;
  ws.getCell('B6').value = '기획팀';
  ws.getCell('C6').value = 500;
  ws.getCell('D6').value = '미정';
  ws.getCell('B7').value = '기획팀';
  ws.getCell('C7').value = 200;
  ws.getCell('D7').value = 300;
  ws.getCell('B8').value = '합계';
  ws.getCell('C8').value = 1700;
  ws.getCell('D8').value = 700;
  ws.getCell('B3').value = '(단위: 원)';
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('원본 칸 주소', () => {
  it('열 글자·주소 꼴', () => {
    expect([1, 26, 27, 52, 703].map(columnLetters)).toEqual(['A', 'Z', 'AA', 'AZ', 'AAA']);
    expect(sourceCellAddress({ origin: { sheet: '예산', row: 3, col: 1 } }, 2, 1)).toBe('예산!C5');
    expect(sourceCellAddress({ origin: { sheet: "부서 '예산'", row: 0, col: 0 } }, 1, 0)).toBe("'부서 ''예산'''!A1");
    expect(sourceCellAddress({ origin: { sheet: null, row: 0, col: 0 } }, 3, null)).toBe('3행');
    expect(sourceCellAddress({}, 3, 1)).toBeNull();
  });

  it('엑셀 표가 원래 자리를 남기고, 취합의 원본 대응·뺀 행·읽지 못한 칸에 주소가 실린다', async () => {
    const bytes = await workbook();
    const ex = await readAttachment(bytes, '기획팀 실적.xlsx');
    const t = ex.tables.find((x) => x.columns.includes('예산액'))!;
    expect(t.origin?.sheet).toBe('부서 예산');
    const r = aggregateCollection({
      sources: [{ id: 's1', name: '기획팀 실적.xlsx', sha256: 'x'.repeat(64), text: ex.text, tables: ex.tables, truncated: false }],
      expectedDepartments: ['기획팀'],
      fieldNames: ['예산액', '집행액'],
    });
    const budget = r.trace.filter((x) => x.field === '예산액').map((x) => x.cell);
    expect(budget).toEqual(["'부서 예산'!C5", "'부서 예산'!C6", "'부서 예산'!C7"]);
    expect(r.trace.find((x) => x.field === '집행액')?.cell).toBe("'부서 예산'!D5");
    expect(r.skippedRows.map((s) => s.cell)).toEqual(["'부서 예산'!8행"]);
    expect(r.unreadable.map((u) => u.cell)).toEqual(["'부서 예산'!D6"]);
  });

  it('CSV는 시트 이름 없이, 원래 자리를 모르는 표는 주소를 지어내지 않는다', () => {
    const csv = readCsvTables(Buffer.from('부서,예산액\n기획팀,100\n', 'utf8'));
    expect(csv.tables[0].origin).toEqual({ sheet: null, row: 0, col: 0 });
    const r = aggregateCollection({
      sources: [{ id: 's1', name: '기획팀.csv', sha256: 'y'.repeat(64), text: '', tables: csv.tables, truncated: false }],
      expectedDepartments: ['기획팀'],
      fieldNames: ['예산액'],
      decisions: { sourceUnits: { s1: '원' } },
    });
    expect(r.trace[0].cell).toBe('B2');
    const noOrigin = csv.tables.map(({ origin: _o, ...rest }) => rest);
    const r2 = aggregateCollection({
      sources: [{ id: 's1', name: '기획팀.csv', sha256: 'y'.repeat(64), text: '', tables: noOrigin, truncated: false }],
      expectedDepartments: ['기획팀'],
      fieldNames: ['예산액'],
      decisions: { sourceUnits: { s1: '원' } },
    });
    expect(r2.trace[0].cell).toBeUndefined();
  });
});
