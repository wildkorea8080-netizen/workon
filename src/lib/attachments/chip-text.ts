import type { AttachmentSummary } from './types';

/**
 * 읽힌 첨부 칩의 글(2026-12-25) — "준비됨 · 12쪽 · 표 2개". 읽어 둔 요약 값만 쓴다(없거나 이상하면 적지 않는다).
 * 직원이 파일이 다 읽혔는지(쪽 수가 맞는지) 보내기 전에 알 수 있게.
 */
const count = (n: unknown): number => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);

export function attachmentReadyText(summary: AttachmentSummary | null | undefined): string {
  const parts = ['준비됨'];
  if (!summary) return parts[0];
  const pages = count(summary.pages);
  if (pages) parts.push(`${pages.toLocaleString('ko-KR')}${summary.kind === 'presentation' ? '장' : '쪽'}`);
  const sheets = Array.isArray(summary.sheets) ? summary.sheets.length : 0;
  if (sheets) parts.push(`시트 ${sheets}개`);
  const tables = Array.isArray(summary.tables) ? summary.tables.length : 0;
  if (tables) parts.push(`표 ${tables}개`);
  return parts.join(' · ');
}
