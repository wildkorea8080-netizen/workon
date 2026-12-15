import { describe, expect, it } from 'vitest';
import { readTemplate, fillTemplate, MAX_SLOTS, tableCellsLeftReason } from '@/lib/doc-fill';
import { extractTextFromHwp } from '@/lib/hwp';
import { buildHwpx, para, tableAt } from './fixtures/hwpx';

/**
 * 긴 빈 표가 든 기관 양식(2026-12-14 — 로고·60행 빈 표·번호 제목이 든 실제 한글 양식으로 찾음): 표 빈칸이 자리 상한(100곳)을
 * 넘기면 예전에는 문서를 아예 만들지 못했다. 이제 본문 자리만으로 상한 안이면 양식 그대로 본문만 채우고 표 빈칸은 남긴다.
 */
async function longTableForm(sections = 2, mark: (i: number) => string = (i) => `${i + 1}.`): Promise<Buffer> {
  const rows = Array.from({ length: 60 }, (_, i) => [String(i + 1), `세부 항목 ${i + 1}`, '', '']);
  const heads = Array.from({ length: sections }, (_, i) => para(`${mark(i)} 항목 ${i + 1}`) + para('○ ○○○')).join('');
  return buildHwpx(para('2026년 사업 추진 계획') + heads + tableAt([['번호', '항목', '예산', '담당'], ...rows], { addr: true }));
}

describe('긴 빈 표가 든 양식', () => {
  it('본문 자리만 읽고 이유를 알린다 — 자리 번호는 원래 번호 그대로', async () => {
    const read = await readTemplate(await longTableForm(), 'form.hwpx');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.mode).toBe('fill');
    expect(read.reason).toBe(tableCellsLeftReason(120));
    expect(read.reason).toContain('{{항목 이름}} 표시를 넣어 다시 올려 주세요');
    expect(read.slots.map((s) => [s.id, s.kind, s.label])).toEqual([
      ['s1', 'section', '1. 항목 1'],
      ['s2', 'section', '2. 항목 2'],
    ]);
  });

  it('본문만 채우고 표 빈칸은 못 채움으로 세지 않는다 — 표는 그대로', async () => {
    const bytes = await longTableForm();
    const out = await fillTemplate(bytes, 'form.hwpx', [
      { slot_id: 's1', text: '○ 배경 글' },
      { slot_id: 's2', text: '○ 내용 글' },
    ]);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.filled).toEqual(['1. 항목 1', '2. 항목 2']);
    expect(out.unfilled).toEqual([]);
    const text = await extractTextFromHwp(out.bytes, 'out.hwpx');
    expect(text).toContain('○ 배경 글');
    expect(text).toContain('| 60 | 세부 항목 60 |  |  |');
  });

  it('표 칸 자리 번호로는 채우지 않는다(읽기에서 뺀 자리)', async () => {
    const out = await fillTemplate(await longTableForm(), 'form.hwpx', [{ slot_id: 's3', text: 'x' }]);
    expect(out).toEqual({ ok: false, reason: expect.stringContaining('양식에 없는 자리 번호') });
  });

  it('본문 자리만으로도 넘치거나 본문 자리가 없으면 예전처럼 상한 안내', async () => {
    const many = await readTemplate(await longTableForm(MAX_SLOTS + 1, () => '□'), 'many.hwpx');
    expect(many).toEqual({ ok: false, reason: expect.stringContaining(`상한(${MAX_SLOTS}곳)`) });
    const cellsOnly = await readTemplate(await buildHwpx(tableAt([['항목', ...Array.from({ length: MAX_SLOTS + 1 }, () => '')]])), 'c.hwpx');
    expect(cellsOnly).toEqual({ ok: false, reason: expect.stringContaining('{{항목 이름}} 표시를 넣으면 그 자리만 채웁니다') });
  });
});
