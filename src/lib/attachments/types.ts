/** 첨부 읽기에서 오가는 타입. 표 엔진(S3-b)도 같은 형태를 받는다. */

export type Cell = string | number | null;

export interface TableMerge {
  row: number;
  col: number;
  rows: number;
  cols: number;
}

export interface ExtractedTable {
  /** 't1'… 파일 안 순서대로 */
  id: string;
  /** 시트 이름(+ ' 표 2') 또는 '표 3' */
  title: string;
  /** 병합은 주인 칸에만 값, 나머지 null */
  cells: Cell[][];
  merges: TableMerge[];
  /** 0부터 */
  header: { from: number; to: number };
  /** header로 만든 열 이름 (header.ts) */
  columns: string[];
  caption?: string;
  /** 잘린 원래 크기 */
  truncated?: { rows?: number; cols?: number };
  /**
   * (2026-12-06) 엑셀·CSV 표의 원래 자리 — cells[0][0]이 시트(CSV는 sheet null)의 몇째 행·열인지(0부터).
   * 자료 취합이 원본 칸 주소('예산!C5')를 적는다. 이 칸이 없는 표(옛 읽은 내용·한글·PDF)는 주소를 지어내지 않는다
   */
  origin?: { sheet: string | null; row: number; col: number };
}

export interface AttachmentExtract {
  kind: 'spreadsheet' | 'document' | 'presentation' | 'text';
  text: string;
  tables: ExtractedTable[];
  pages?: number;
  sheets?: string[];
  warnings: string[];
}

export interface AttachmentSummary {
  kind: AttachmentExtract['kind'];
  pages?: number;
  sheets?: string[];
  chars: number;
  /**
   * rows = 머리글 아래 행 수. caption(단위 줄 등)과 잘림은 개요에 실려 모델이 매 턴 본다 —
   * 경고 상한(파일당 3개)에 가려도 '단위: 천원'·'일부만 읽음'을 놓치지 않게. 없으면 키가 없다
   */
  tables: { id: string; title: string; rows: number; columns: string[]; caption?: string; truncated?: boolean }[];
  warnings: string[];
}

export interface AttachmentRow {
  id: string;
  user_id: string;
  conversation_id: string | null;
  file_name: string;
  size_bytes: number;
  status: 'pending' | 'ready' | 'failed';
  summary: AttachmentSummary | null;
  error: string | null;
  created_at: string;
}
