import type { ExtractedTable, TableMerge } from './types';
import { MAX_TABLE_COLS, MAX_TABLE_ROWS } from './limits';
import { buildTable, captionAbove, gridMarkdown } from './header';
import { truncationWarnings } from './tables-hwpx';
import { stripLineEndBlanks } from '@/lib/text-trim';

/**
 * 워드(DOCX)를 본문 글과 계산용 표로 — mammoth가 만든 HTML을 훑는다(2026-12-14 실제 워드 파일로 찾음).
 *
 * 예전에는 mammoth의 날 글(extractRawText)만 읽어 표가 하나도 나오지 않았고(표 합치기에 쓸 수 없음), 본문에서는 칸 글이
 * 한 줄씩 흩어져 어느 열의 값인지 잃었다. 이제 표는 HWP·HWPX 본문처럼 마크다운 표로 제자리에 두고, 같은 표를 계산용 표로도 낸다
 * (병합은 colspan·rowspan, 주인 칸에만 값 — 엑셀·한글 표와 같은 규칙). 표 바로 위 문단은 캡션('(단위: 천원)').
 * 표 안의 표는 바깥 칸의 글로 잇는다(HWPX는 따로 표로 내지만 mammoth HTML에서는 칸 경계를 믿기 어렵다).
 * mammoth HTML은 정해진 태그만 쓰므로(p·h1~h6·li·table·tr·td·th·br·strong 등) 작은 낱말 훑기로 충분하다.
 */

interface RawCell {
  row: number;
  col: number;
  rows: number;
  cols: number;
  parts: string[];
}

interface Frame {
  cells: RawCell[];
  /** 차지한 자리 'r,c' */
  taken: Set<string>;
  row: number;
  col: number;
  cell: RawCell | null;
  caption?: string;
}

const BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li']);

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|#39);/gi, (m, e: string) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos' || k === '#39') return "'";
    const code = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });
}

function spanAttr(attrs: string, name: string): number {
  const m = new RegExp(`\\b${name}\\s*=\\s*"(\\d+)"`, 'i').exec(attrs);
  const v = m ? Number(m[1]) : 1;
  return Number.isInteger(v) && v >= 1 ? Math.min(v, 10_000) : 1;
}

const cellText = (c: RawCell) => stripLineEndBlanks(c.parts.join(''), { lineEnds: 'newline' }).replace(/\n{2,}/g, '\n').trim();

/** 칸 배열로(tables-hwpx의 toGrid와 같은 규칙). 칸이 없으면 null */
function toGrid(frame: Frame): { cells: (string | null)[][]; merges: TableMerge[]; truncated?: { rows?: number; cols?: number } } | null {
  if (frame.cells.length === 0) return null;
  let height = 0;
  let width = 0;
  for (const c of frame.cells) {
    if (c.row + c.rows > height) height = c.row + c.rows;
    if (c.col + c.cols > width) width = c.col + c.cols;
  }
  const rows = Math.min(height, MAX_TABLE_ROWS);
  const cols = Math.min(width, MAX_TABLE_COLS);
  const cells: (string | null)[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => null));
  const merges: TableMerge[] = [];
  for (const c of frame.cells) {
    if (c.row >= rows || c.col >= cols) continue;
    const text = cellText(c);
    cells[c.row][c.col] = text === '' ? null : text;
    const mr = Math.min(c.rows, rows - c.row);
    const mc = Math.min(c.cols, cols - c.col);
    if (mr > 1 || mc > 1) merges.push({ row: c.row, col: c.col, rows: mr, cols: mc });
  }
  const truncated: { rows?: number; cols?: number } = {};
  if (height > MAX_TABLE_ROWS) truncated.rows = height;
  if (width > MAX_TABLE_COLS) truncated.cols = width;
  return truncated.rows || truncated.cols ? { cells, merges, truncated } : { cells, merges };
}

export function readDocxHtml(html: string): { text: string; tables: ExtractedTable[]; warnings: string[] } {
  const blocks: string[] = [];
  /** 마지막 최상위 표 뒤의 최상위 문단 — 다음 표의 캡션 후보 */
  let topLines: string[] = [];
  let cur = '';
  const stack: Frame[] = [];
  const tables: ExtractedTable[] = [];
  const warnings: string[] = [];

  const flush = () => {
    const t = stripLineEndBlanks(cur, { lineEnds: 'newline' }).trim();
    if (t) {
      blocks.push(t);
      topLines.push(t);
    }
    cur = '';
  };
  const write = (s: string) => {
    const top = stack[stack.length - 1];
    if (!top) cur += s;
    else if (top.cell) top.cell.parts.push(s);
  };

  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[5] !== undefined) {
      write(decodeEntities(m[5]));
      continue;
    }
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    const attrs = m[3] ?? '';
    const top = stack[stack.length - 1];

    if (name === 'br') {
      write('\n');
    } else if (BLOCKS.has(name)) {
      if (!top) {
        if (!closing) {
          flush();
          if (name === 'li') cur = '- ';
        } else {
          flush();
        }
      } else if (top.cell) {
        top.cell.parts.push('\n');
      }
    } else if (name === 'table') {
      if (!closing) {
        if (!top) flush();
        stack.push({
          cells: [],
          taken: new Set(),
          row: -1,
          col: 0,
          cell: null,
          ...(top ? {} : { caption: captionAbove(topLines) }),
        });
      } else {
        const frame = stack.pop();
        if (!frame) continue;
        const grid = toGrid(frame);
        const parent = stack[stack.length - 1];
        if (parent) {
          // 표 안의 표는 바깥 칸의 글로
          if (parent.cell && grid) {
            const flat = grid.cells.map((r) => r.filter((v) => v != null).join(' ')).filter(Boolean).join('\n');
            parent.cell.parts.push(`\n${flat}\n`);
          }
          continue;
        }
        topLines = [];
        if (!grid) continue;
        const index = tables.length + 1;
        const title = `표 ${index}`;
        tables.push(buildTable(index, title, grid.cells, grid.merges, frame.caption, grid.truncated));
        warnings.push(...truncationWarnings(title, grid.truncated));
        const md = gridMarkdown(grid.cells);
        if (md) blocks.push(md);
      }
    } else if (top && name === 'tr') {
      if (!closing) {
        top.row += 1;
        top.col = 0;
      }
    } else if (top && (name === 'td' || name === 'th')) {
      if (!closing) {
        if (top.row < 0) top.row = 0;
        while (top.taken.has(`${top.row},${top.col}`)) top.col += 1;
        const rows = spanAttr(attrs, 'rowspan');
        const cols = spanAttr(attrs, 'colspan');
        const cell: RawCell = { row: top.row, col: top.col, rows, cols, parts: [] };
        // 차지하는 자리는 표 상한까지만 적는다 — 엄청난 rowspan이 메모리를 정하지 않게
        for (let r = top.row; r < Math.min(top.row + rows, MAX_TABLE_ROWS + 1); r += 1) {
          for (let c = top.col; c < Math.min(top.col + cols, MAX_TABLE_COLS + 1); c += 1) top.taken.add(`${r},${c}`);
        }
        top.cells.push(cell);
        top.cell = cell;
        top.col += cols;
      } else {
        top.cell = null;
      }
    }
  }
  flush();
  return { text: blocks.join('\n\n'), tables, warnings };
}
