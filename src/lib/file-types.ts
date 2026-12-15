/**
 * 업로드 허용 파일 형식 — **여기 한 곳에만 둡니다.**
 *
 * 목록이 서버 검증·파일 선택창(accept)·화면 안내 네 곳에 흩어져 있었고,
 * XLSX를 추가했을 때 서버만 바뀌어 화면이 파일을 먼저 막았습니다. 그 전에는
 * HWP를 추가했는데 오류 문구만 옛 목록으로 남아 있었습니다. 같은 종류의
 * 어긋남이 두 번 났으므로 정의를 하나로 모읍니다.
 *
 * 무거운 파서(pdf-parse·mammoth·exceljs)를 끌어오지 않도록 별도 모듈로 둡니다 —
 * 클라이언트 컴포넌트가 import 하기 때문입니다.
 */

/** 확장자 (소문자, 점 포함) */
export const ALLOWED_UPLOAD_EXTENSIONS = [
  '.pdf',
  '.docx',
  '.txt',
  '.hwp',
  '.hwpx',
  '.xlsx',
  '.xlsm',
  '.csv',
  '.pptx',
] as const;

/**
 * MIME 타입.
 *
 * HWP·DOCX는 브라우저가 MIME을 비우거나 application/octet-stream으로 보내는
 * 경우가 있어 확장자 검사와 함께 씁니다. 둘 중 하나만 맞아도 통과시킵니다.
 */
export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/x-hwp',
  'application/haansofthwp',
  'application/hwp+zip',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
] as const;

/** `<input type="file" accept="...">`에 그대로 넣는다 */
export const UPLOAD_ACCEPT_ATTRIBUTE = ALLOWED_UPLOAD_EXTENSIONS.join(',');

/** 화면 안내와 오류 문구에 쓰는 사람이 읽는 목록 (예: "PDF, DOCX, …") */
export const UPLOAD_FORMATS_LABEL = ALLOWED_UPLOAD_EXTENSIONS.map((ext) =>
  ext.slice(1).toUpperCase()
).join(', ');

export function hasAllowedUploadExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/**
 * 파일 하나의 상한.
 *
 * 화면과 서버가 서로 다른 숫자를 들고 있었다 — 화면은 10MB라 안내하고
 * 서버는 20MB까지 받았다. 담당자는 12MB 문서를 올릴 수 있는데도 못 올린다고
 * 읽는다. 형식 목록을 한 곳에 모은 것과 같은 이유로 크기도 여기 둔다.
 */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/**
 * 비서 하나에 붙일 수 있는 **지금 판** 문서 수(지난 판은 세지 않는다).
 *
 * 처음엔 10개, 다음엔 50개였다. 2026-12-15 첫 도입 기관(협회)이 규정 비서 하나에
 * 정관·직제·인사·보수·복무·여비·회계·계약·감사·위임전결 규정과 각종 지침을 모두 올리는데,
 * 50개는 한 기관의 규정집만으로도 닿는다. 게다가 개정본을 올릴 때마다 지난 판이 행으로
 * 남아 함께 세어져, 몇 번 개정하면 지금 쓰는 규정이 50개가 안 돼도 막혔다.
 * 읽기·색인은 NODA가 하므로 예전의 '임베딩 비용이 선형으로 는다'는 이유는 없어졌다.
 * 그래도 무제한은 아니다 — 비서 문서를 읽는 길 몇 곳이 한 번에 1,000행을 읽는다.
 *
 * **상한이 화면에만 있었다.** `/api/upload`에는 개수 검사가 아예 없어,
 * 화면을 거치지 않으면 얼마든지 붙일 수 있었다. 서버가 판정한다 — 화면 검사는 표시일 뿐이다.
 */
export const MAX_AGENT_DOCUMENTS = 300;

/** 사람이 읽는 크기 표기 */
export const MAX_UPLOAD_SIZE_LABEL = `${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)}MB`;
