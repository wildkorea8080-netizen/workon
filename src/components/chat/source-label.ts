// 화면용 순수 함수 — config.ts·noda.ts를 가져오지 않는다(둘 다 서버 환경 변수를 읽는다).
// NODA 파일 이름 앞부분(`{uuid}__`)을 떼는 정규식은 noda.ts의 것과 같은 모양으로 여기에도 둔다.

const NODA_PREFIX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}__/gi;

/** 모델·사용자에게 `{document_id}__` 앞부분이 보이지 않게 한다(서버가 이미 떼지만 화면도 한 번 더) */
export function stripNodaPrefixes(text: string): string {
  return text.replace(NODA_PREFIX, '');
}

/** 답변 속 `[n]`을 근거 창 단추로 바꿀 때 쓰는 링크 주소 앞부분 — 화면 밖으로 나가는 주소가 아니다 */
export const CITE_HREF_PREFIX = '#cite-';

const CITE_MARK = /\[(\d{1,3})\](?!\()/g;

function linkPlain(text: string, valid: ReadonlySet<number>): string {
  return text.replace(CITE_MARK, (mark, n: string) => (valid.has(Number(n)) ? `[${n}](${CITE_HREF_PREFIX}${n})` : mark));
}

/**
 * 답변 마크다운의 `[n]`(출처에 있는 번호만)을 링크로 바꿔, 눌러서 그 근거 창을 열게 한다.
 * 이미 링크인 `[1](…)`과 코드(``` 블록·`인라인`) 안은 건드리지 않는다. 저장된 답변 글은 그대로다 — 그릴 때만 바꾼다.
 */
export function linkCitations(markdown: string, valid: ReadonlySet<number>): string {
  if (valid.size === 0) return markdown;
  return markdown
    .split(/(```[\s\S]*?```)/)
    .map((block, i) =>
      i % 2 === 1
        ? block
        : block
            .split(/(`[^`\n]*`)/)
            .map((part, j) => (j % 2 === 1 ? part : linkPlain(part, valid)))
            .join('')
    )
    .join('');
}

/** `linkCitations`가 만든 링크 주소에서 번호를 읽는다. 다른 주소면 null */
export function citationNumber(href: string | undefined): number | null {
  if (!href || !href.startsWith(CITE_HREF_PREFIX)) return null;
  const n = Number(href.slice(CITE_HREF_PREFIX.length));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** 출처 번호 — NODA 근거 묶음의 `[n]`(답변 속 번호와 같음). 옛 메시지는 받은 순서(chunkIndex + 1) */
export function sourceNumber(c: { n?: number; chunkIndex: number }): number {
  return typeof c.n === 'number' && Number.isFinite(c.n) ? c.n : c.chunkIndex + 1;
}

export interface SourceTitleInput {
  documentTitle?: string;
  /** 공통 자료실 조각이면 `'common'` */
  scope?: 'common';
  editionYear?: number;
}

/**
 * 출처 제목 — 공통 자료실 조각은 `[공통] 제목(2026)`(연도 없으면 괄호 없이, 제목 없으면 `문서`),
 * 비서 문서 조각(`scope` 없음·옛 메시지)은 지금 그대로 제목(`{uuid}__` 뗌, 없으면 `제목 없는 문서`).
 */
export function sourceTitleLabel(c: SourceTitleInput): string {
  const title = typeof c.documentTitle === 'string' ? stripNodaPrefixes(c.documentTitle) : '';
  if (c.scope !== 'common') return title || '제목 없는 문서';
  const year = typeof c.editionYear === 'number' && Number.isFinite(c.editionYear) ? `(${c.editionYear})` : '';
  return `[공통] ${title || '문서'}${year}`;
}

/**
 * 근거 칩의 시행일(2026-11-12) — 기관 문서의 판에 시행일(`effectiveFrom`, YYYY-MM-DD)이 있으면 `시행 2026.1.1.`(공문 날짜 꼴).
 * 공통 자료실 조각은 기준 연도를 제목에 붙이므로 쓰지 않는다. 꼴이 틀리면 빈 글
 */
export function sourceEffectiveLabel(c: { scope?: 'common'; effectiveFrom?: string }): string {
  if (c.scope === 'common' || typeof c.effectiveFrom !== 'string') return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(c.effectiveFrom);
  return m ? `시행 ${m[1]}.${Number(m[2])}.${Number(m[3])}.` : '';
}

export interface SourceLocationInput {
  page?: number | null;
  /** 문서 제목 — 절 경로의 첫 칸이 문서 제목이면 뗀다(2026-12-15, 칩에 규정 이름이 두 번 보였다) */
  documentTitle?: string | null;
  cellRange?: string | null;
  section?: string | null;
  chunkIndex: number;
  /** NODA 조각은 유사도가 없을 수 있다(0·없음) */
  similarity?: number | null;
}

function clean(value: string | null | undefined): string {
  return typeof value === 'string' ? stripNodaPrefixes(value).trim() : '';
}

const squash = (v: string): string => v.normalize('NFC').replace(/\s+/g, '');

/** 파일 이름이 제목으로 쓰일 때의 확장자 — 비교에서 뗀다 */
const EXT = /\.(hwpx?|pdf|docx?|txt|xlsx|xlsm|csv|pptx)$/i;

/**
 * 절 경로(`가상식품산업협회 복무규정 › 제3장 휴가 › 제12조`)의 첫 칸이 문서 제목이면 뗀다 — 문서는 대개 제목을 첫 머리로 두어 NODA 경로의
 * 첫 칸이 되고, 칩은 제목 뒤에 위치를 붙이므로 이름이 두 번 보였다. 띄어쓰기·확장자를 빼고 같거나, 한쪽이 다른 쪽을 품을 때(4자 이상, '제N…'은 아님).
 * (2026-12-16) 첫 칸이 제목보다 긴 경우('가상식품산업협회 복무규정' ⊃ '복무규정')·제목 뒤 본문까지 삼킨 첫 칸도 뗀다
 */
function withoutTitleHead(section: string, title: string): string {
  if (!title) return section;
  const parts = section.split(' › ');
  const head = squash(parts[0]);
  const t = squash(title.replace(EXT, ''));
  if (!head || /^제\d/.test(head)) return section;
  const same = head === t || (head.length >= 4 && t.includes(head)) || (t.length >= 4 && head.includes(t));
  return same ? parts.slice(1).join(' › ') : section;
}

/** 경로 한 칸의 상한 — 장·절 머리가 없는 규정은 NODA가 제목 아래 본문까지 머리로 묶어 칩이 한 문단만큼 길어졌다(2026-12-16, 한글 규정으로 찾음) */
export const SECTION_PART_MAX = 30;

function shortParts(section: string): string {
  return section
    .split(' › ')
    .map((p) => {
      const t = p.trim();
      return [...t].length > SECTION_PART_MAX ? `${[...t].slice(0, SECTION_PART_MAX).join('').trimEnd()}…` : t;
    })
    .filter(Boolean)
    .join(' › ');
}

/**
 * 출처 위치 줄. 쪽이 있으면 `p.12 · 제3장 › 여비`, 칸 주소면 `표.csv!A3:D20`,
 * 절만 있으면 절, 셋 다 없으면(옛 메시지) 옛 표시 `청크 N • 유사도: X%`.
 * 유사도가 0이거나 없으면(위치 없는 NODA 조각) `청크 N`만 — '유사도: 0.0%'는 틀린 정보처럼 보인다.
 */
export function sourceLocationLabel(c: SourceLocationInput): string {
  const section = shortParts(withoutTitleHead(clean(c.section), clean(c.documentTitle)));
  if (typeof c.page === 'number' && Number.isFinite(c.page)) {
    return section ? `p.${c.page} · ${section}` : `p.${c.page}`;
  }
  const cellRange = clean(c.cellRange);
  if (cellRange) return cellRange;
  if (section) return section;
  const similarity = c.similarity;
  if (typeof similarity !== 'number' || !Number.isFinite(similarity) || similarity <= 0) {
    return `청크 ${c.chunkIndex + 1}`;
  }
  return `청크 ${c.chunkIndex + 1} • 유사도: ${(similarity * 100).toFixed(1)}%`;
}

/**
 * 직원·근거 창에 보이는 위치(2026-12-15) — 위치를 모르는 NODA 조각의 `청크 N`은 직원에게 뜻 없는 내부 말이라 빈 글로(제목만 보인다).
 * 옛 메시지의 `청크 N • 유사도: X%`는 그대로
 */
export function sourcePlaceLabel(c: SourceLocationInput): string {
  const where = sourceLocationLabel(c);
  return /^청크 \d+$/.test(where) ? '' : where;
}

/** 근거 칩 글 — `[n]`은 부르는 쪽이 붙인다. 위치를 모르면 제목만 */
export function sourceChipLabel(c: SourceTitleInput & SourceLocationInput): string {
  const where = sourcePlaceLabel(c);
  return where ? `${sourceTitleLabel(c)} · ${where}` : sourceTitleLabel(c);
}

const DOC_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 근거 창 '원본 열기'의 주소(2026-11-05) — 비서 문서는 `/api/documents/{id}/original`, 공통 자료실은 `/api/common-documents/{id}/original`.
 * 쪽이 있으면 `?page=N`(서버가 PDF만 그 쪽으로 연다). 문서 id가 uuid가 아니면 null(단추를 숨김). 권한은 서버가 본다
 */
export function sourceOriginalHref(c: { documentId: string; scope?: 'common'; page?: number | null }): string | null {
  if (!DOC_ID.test(c.documentId)) return null;
  const base = `/api/${c.scope === 'common' ? 'common-documents' : 'documents'}/${c.documentId.toLowerCase()}/original`;
  return typeof c.page === 'number' && Number.isInteger(c.page) && c.page > 0 ? `${base}?page=${c.page}` : base;
}

/** 근거 창 '원문에서 보기'의 주소(2026-11-06) — 원본을 글로 읽는 `…/text`. 문서 id가 uuid가 아니면 null */
export function sourceTextHref(c: { documentId: string; scope?: 'common' }): string | null {
  if (!DOC_ID.test(c.documentId)) return null;
  return `/api/${c.scope === 'common' ? 'common-documents' : 'documents'}/${c.documentId.toLowerCase()}/text`;
}
