/**
 * 국가법령정보 공동활용 커넥터 (법제처).
 *
 * 같은 엔드포인트에서 target 파라미터만 바꾸면 법률뿐 아니라 자치법규(조례·규칙),
 * 행정규칙(훈령·예규·고시), 판례, 법령해석례를 모두 조회할 수 있습니다.
 * 공공기관 실무에서는 법률보다 조례·훈령·유권해석을 찾는 일이 더 잦아
 * 전 부서 도달률이 가장 높은 커넥터입니다.
 *
 * 모든 계약은 문서가 아니라 실제 호출로 확인했습니다.
 *   검색  GET /DRF/lawSearch.do?OC=&target=&type=JSON&query=&display=
 *   본문  GET /DRF/lawService.do?OC=&target=&type=JSON&{ID|MST}=
 *
 * target마다 응답 봉투 이름과 식별자 파라미터가 다릅니다 (RESOURCES 참조).
 * 판례는 검색만 되고 본문 조회는 OC=test로 거부됩니다.
 */

import { CONNECTOR_LABELS } from '@/lib/connector-labels';
import { LAW_API_OC } from '@/lib/config';
import {
  fetchJson,
  toArray,
  toolError,
  type Connector,
  type ToolDefinition,
  type ToolResult,
} from './types';

const SEARCH_URL = 'https://www.law.go.kr/DRF/lawSearch.do';
const DETAIL_URL = 'https://www.law.go.kr/DRF/lawService.do';

const MAX_SEARCH_RESULTS = 20;
/** 조문 전체를 그대로 넘기면 컨텍스트를 다 잡아먹는다 */
const MAX_ARTICLES = 60;
/** 판례 본문은 길다. 전문을 다 실으면 다른 근거가 밀려나므로 자른다. */
const MAX_PREC_CHARS = 4000;

interface ResourceSpec {
  /** API의 target 파라미터 */
  target: string;
  /** 검색 응답의 최상위 키 */
  searchEnvelope: string;
  /** 검색 응답에서 목록이 담긴 키 */
  listKey: string;
  /** 결과 표시에 쓸 필드들 */
  titleField: string;
  /** 본문 조회에 넘길 식별자 필드 */
  idField: string;
  /** 본문 조회 파라미터 이름 (target마다 다르다) */
  idParam: 'ID' | 'MST';
  /** 공개 인용 링크 */
  publicUrl: (id: string) => string;
  /** 본문 조회 지원 여부 */
  detail: boolean;
  /** 목록 한 건을 보조 설명으로 */
  describe: (row: Record<string, string | undefined>) => string[];
}

/**
 * 국가법령정보가 요청 자체를 거절한 응답 — `{ result, msg }`(예: '사용자 정보 검증에 실패하였습니다' — OC가 이 서버 주소에 등록되지 않음).
 * 예전에는 봉투가 없다는 이유로 '응답을 해석할 수 없습니다'만 보여 원인을 알 수 없었다(2026-11-12). 거절이 아니면 null
 */
export function lawApiRejection(payload: Record<string, unknown> | null | undefined): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const msg = typeof payload.msg === 'string' ? payload.msg.trim() : '';
  if (!msg || !('result' in payload)) return null;
  return `국가법령정보가 요청을 거절했습니다: ${msg.slice(0, 120)}${/검증|인증|OC/i.test(msg) ? ' (기관 OC가 이 서버 주소에 등록됐는지 확인하세요)' : ''}`;
}

function formatDate(value?: string) {
  if (!value || value.length !== 8) return value ?? '';
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

/**
 * 판례 응답은 본문에 <br/> 등 HTML 태그가 섞여 온다.
 * 그대로 모델에 넘기면 태그가 답변에 새어 나오므로 줄바꿈으로 바꿔 없앤다.
 */
function stripTags(value: string) {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 값이 비어 있으면 그 항목 자체를 빼기 위해 빈 문자열을 돌려준다. */
function section(label: string, value: unknown) {
  const text = stripTags(toArray(value).flat().join('\n'));
  return text ? `[${label}]\n${text}` : '';
}

/**
 * 조회 가능한 자료 종류.
 * 키가 곧 모델에게 노출되는 `type` 값이다.
 */
const RESOURCES: Record<string, ResourceSpec> = {
  법령: {
    target: 'law',
    searchEnvelope: 'LawSearch',
    listKey: 'law',
    titleField: '법령명한글',
    idField: '법령일련번호',
    idParam: 'MST',
    publicUrl: (id) => `https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=${encodeURIComponent(id)}`,
    detail: true,
    describe: (r) => [
      `법령구분: ${r.법령구분명 ?? '-'} / 소관부처: ${r.소관부처명 ?? '-'}`,
      `시행일자: ${formatDate(r.시행일자)} / 공포일자: ${formatDate(r.공포일자)}`,
    ],
  },
  자치법규: {
    target: 'ordin',
    searchEnvelope: 'OrdinSearch',
    listKey: 'law',
    titleField: '자치법규명',
    idField: '자치법규일련번호',
    idParam: 'MST',
    publicUrl: (id) => `https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq=${encodeURIComponent(id)}`,
    detail: true,
    describe: (r) => [
      `지자체: ${r.지자체기관명 ?? '-'} / 종류: ${r.자치법규종류 ?? '-'}`,
      `시행일자: ${formatDate(r.시행일자)} / 분야: ${r.자치법규분야명 ?? '-'}`,
    ],
  },
  행정규칙: {
    target: 'admrul',
    searchEnvelope: 'AdmRulSearch',
    listKey: 'admrul',
    titleField: '행정규칙명',
    idField: '행정규칙일련번호',
    idParam: 'ID',
    publicUrl: (id) => `https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=${encodeURIComponent(id)}`,
    detail: true,
    describe: (r) => [
      `종류: ${r.행정규칙종류 ?? '-'} / 소관부처: ${r.소관부처명 ?? '-'}`,
      `시행일자: ${formatDate(r.시행일자)} / 발령일자: ${formatDate(r.발령일자)}`,
    ],
  },
  판례: {
    target: 'prec',
    searchEnvelope: 'PrecSearch',
    listKey: 'prec',
    titleField: '사건명',
    idField: '판례일련번호',
    idParam: 'ID',
    publicUrl: (id) => `https://www.law.go.kr/LSW/precInfoP.do?precSeq=${encodeURIComponent(id)}`,
    // 본문 조회는 자체 OC로만 열린다. 기본값 OC='test'로는 거부되므로
    // 실패 시 공개 링크 안내로 떨어진다(getContent의 판례 분기 참조).
    detail: true,
    describe: (r) => [
      `법원: ${r.법원명 ?? '-'} / 사건번호: ${r.사건번호 ?? '-'}`,
      `선고일자: ${formatDate(r.선고일자)} / ${r.사건종류명 ?? ''} ${r.판결유형 ?? ''}`.trim(),
    ],
  },
  법령해석례: {
    target: 'expc',
    searchEnvelope: 'Expc',
    listKey: 'expc',
    titleField: '안건명',
    idField: '법령해석례일련번호',
    idParam: 'ID',
    publicUrl: (id) => `https://www.law.go.kr/LSW/expcInfoP.do?expcSeq=${encodeURIComponent(id)}`,
    detail: true,
    describe: (r) => [
      `회신기관: ${r.회신기관명 ?? '-'} / 질의기관: ${r.질의기관명 ?? '-'}`,
      `회신일자: ${formatDate(r.회신일자)} / 안건번호: ${r.안건번호 ?? '-'}`,
    ],
  },
};

const RESOURCE_KEYS = Object.keys(RESOURCES);
const DETAIL_KEYS = RESOURCE_KEYS.filter((k) => RESOURCES[k].detail);

const tools: ToolDefinition[] = [
  {
    name: 'law_search',
    description:
      '국가법령정보에서 법령·자치법규·행정규칙·판례·법령해석례를 검색한다. ' +
      "type으로 종류를 고른다: '법령'(법률·시행령·시행규칙), '자치법규'(지자체 조례·규칙), " +
      "'행정규칙'(훈령·예규·고시), '판례', '법령해석례'(정부 유권해석). " +
      '원문이 필요하면 이 도구로 먼저 검색해 id를 얻은 뒤 law_get_content를 호출한다.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '검색어 (예: 개인정보 보호법, 정보공개 조례)' },
        type: {
          type: 'string',
          enum: RESOURCE_KEYS,
          description: `자료 종류. 기본값 '법령'`,
        },
        limit: { type: 'number', description: `가져올 건수 (기본 5, 최대 ${MAX_SEARCH_RESULTS})` },
      },
      required: ['query'],
    },
  },
  {
    name: 'law_get_content',
    description:
      'law_search로 얻은 id로 원문을 가져온다. ' +
      `본문 조회가 가능한 종류: ${DETAIL_KEYS.join(', ')}. ` +
      "type='법령'일 때는 article로 특정 조문만 지정할 수 있다(그 조문이 '별표 N'을 가리키면 별표 본문도 함께 온다). " +
      "금액·기준표처럼 별표에 있는 내용은 appendix로 별표 번호를 지정해 가져온다. " +
      '판례 본문은 기관 자체 OC일 때만 열린다. 거부되면 검색 결과의 링크를 안내한다.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'law_search가 돌려준 id' },
        type: { type: 'string', enum: DETAIL_KEYS, description: `자료 종류. 기본값 '법령'` },
        article: {
          type: 'string',
          description: "조문 번호. 예: '15'. type='법령'에서만 쓰이고, 생략하면 전체를 가져온다.",
        },
        appendix: {
          type: 'string',
          description: "별표 번호. 예: '2', '2의3'. type='법령'에서만 쓰이고, 주면 그 별표 본문만 가져온다.",
        },
      },
      required: ['id'],
    },
  },
];

// ── 검색 ─────────────────────────────────────────────────────

type SearchRow = Record<string, string | undefined>;

/** 검색 한 번 — 목록 행과 전체 건수. 실패는 ToolResult(isError)로 돌려준다 */
async function searchRows(query: string, typeKey: string, limit: number): Promise<{ spec: ResourceSpec; rows: SearchRow[]; total: unknown } | ToolResult> {
  const spec = RESOURCES[typeKey];
  if (!spec) {
    return toolError(`type은 ${RESOURCE_KEYS.join(', ')} 중 하나여야 합니다. (받은 값: ${typeKey})`);
  }

  const url =
    `${SEARCH_URL}?OC=${encodeURIComponent(LAW_API_OC)}&target=${spec.target}&type=JSON` +
    `&query=${encodeURIComponent(query)}&display=${limit}`;

  let payload: Record<string, any>;
  try {
    payload = await fetchJson(url);
  } catch (err: any) {
    return toolError(`${typeKey} 검색에 실패했습니다: ${err?.message ?? '알 수 없는 오류'}`);
  }

  const body = payload[spec.searchEnvelope];
  if (!body) {
    const rejected = lawApiRejection(payload);
    return toolError(rejected ?? `${typeKey} 검색 응답을 해석할 수 없습니다.`);
  }
  return { spec, rows: toArray<SearchRow>(body[spec.listKey]), total: body.totalCnt };
}

async function search(input: Record<string, unknown>): Promise<ToolResult> {
  const query = String(input.query ?? '').trim();
  if (!query) return toolError('검색어가 필요합니다.');

  const typeKey = String(input.type ?? '법령').trim();
  const limit = Math.min(Math.max(Number(input.limit) || 5, 1), MAX_SEARCH_RESULTS);
  const found = await searchRows(query, typeKey, limit);
  if ('content' in found) return found;
  const { spec, rows } = found;
  const body = { totalCnt: found.total };
  if (rows.length === 0) {
    return { content: `"${query}"에 해당하는 ${typeKey}을(를) 찾지 못했습니다.`, sources: [] };
  }

  const lines = rows.map((row, index) => {
    const id = row[spec.idField] ?? '';
    return [
      `${index + 1}. ${row[spec.titleField] ?? '(제목 없음)'}`,
      ...spec.describe(row).map((line) => `   ${line}`),
      `   id: ${id}`,
    ].join('\n');
  });

  const note = spec.detail ? '' : `\n\n(${typeKey}는 본문 조회가 지원되지 않습니다. 링크를 안내하세요.)`;

  return {
    content:
      `[${typeKey}] "${query}" 검색 결과 ${rows.length}건 (전체 ${body.totalCnt ?? rows.length}건)\n\n` +
      lines.join('\n\n') +
      note,
    sources: rows
      .filter((row) => row[spec.idField])
      .map((row) => ({
        title: `${row[spec.titleField] ?? typeKey}`,
        url: spec.publicUrl(row[spec.idField]!),
      })),
  };
}

// ── 본문 ─────────────────────────────────────────────────────

interface ItemRow { 목번호?: string; 목내용?: string | string[] | string[][] }
interface ClauseRow { 호번호?: string; 호내용?: string | string[]; 목?: ItemRow | ItemRow[] }
interface ParagraphRow { 항번호?: string; 항내용?: string | string[]; 호?: ClauseRow | ClauseRow[] }
interface ArticleRow {
  조문번호?: string;
  조문제목?: string;
  /** 조문 제목 줄만 담긴다. 실제 본문은 항/호에 있다. */
  조문내용?: string | string[];
  항?: ParagraphRow | ParagraphRow[];
  /** '조문'이면 실제 조문, '전문'이면 편/장/절 머리글 */
  조문여부?: string;
}

/**
 * 조문 한 건을 텍스트로 만든다.
 *
 * 주의: 조문내용에는 "제15조(개인정보의 수집·이용)" 같은 제목 줄만 들어 있고
 * 실제 규정 내용은 항 → 호 → 목 계층에 있다. 조문내용만 읽으면 제목만 나온다.
 * 목(가·나·다…)을 빼면 '다음 각 목의 어느 하나에 해당하는 계약'까지만 남아 금액 기준 같은 실제 내용이 사라진다
 * (2026-12-13 — 지방계약법 시행령 제25조 제1항 제5호의 소액 수의계약 금액이 앱에 가지 않았다).
 */
/** 항·호·목 내용 — 글 하나, 줄 배열, 겹 배열(여러 줄 목이 [[…]]로 온다)을 모두 줄로 잇는다 */
function lawText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(lawText).filter(Boolean).join('\n');
  return '';
}

function renderArticle(article: ArticleRow): string {
  const parts = [toArray(article.조문내용).join('\n').trim()];

  for (const paragraph of toArray(article.항)) {
    const body = lawText(paragraph.항내용).trim();
    if (body) parts.push(body);

    for (const clause of toArray(paragraph.호)) {
      const clauseBody = lawText(clause.호내용).trim();
      if (clauseBody) parts.push(`  ${clauseBody}`);
      for (const item of toArray(clause.목)) {
        const itemBody = lawText(item.목내용).trim();
        if (itemBody) parts.push(`    ${itemBody}`);
      }
    }
  }

  return parts.filter(Boolean).join('\n');
}

/** 법령·자치법규는 조문 구조가 같다 */
/** 별표 하나를 실을 때 상한 — 금액표는 대개 3,000자 안 */
export const APPENDIX_MAX = 4000;

interface LawAppendix { key: string; label: string; text: string }

/** '2'·'2의3'·'별표 2의3' → '2-3'(가지 없으면 '2-0') */
export function appendixKey(raw: string): string | null {
  const m = raw.replace(/\s+/g, '').replace(/^별표/, '').match(/^(\d{1,4})(?:의(\d{1,3}))?$/);
  return m ? `${Number(m[1])}-${Number(m[2] ?? 0)}` : null;
}

/** 법령 본문의 별표(서식 아닌 것) — 줄 끝 공백을 걷고 상한에서 자른다 */
export function lawAppendices(law: any): LawAppendix[] {
  return toArray<any>(law?.['별표']?.['별표단위'])
    .filter((u) => u && String(u['별표구분'] ?? '별표') === '별표' && u['별표내용'])
    .map((u) => {
      const no = Number(u['별표번호']);
      const branch = Number(u['별표가지번호'] ?? 0);
      const label = `별표 ${no}${branch ? `의${branch}` : ''}`;
      const raw = lawText(u['별표내용']).split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
      const text = raw.length > APPENDIX_MAX ? `${raw.slice(0, APPENDIX_MAX)}\n[별표가 길어 앞 ${APPENDIX_MAX}자만 실었습니다]` : raw;
      return { key: `${no}-${branch}`, label, text: `[${label}] ${String(u['별표제목'] ?? '').trim()}\n${text}` };
    })
    .filter((a) => Number.isFinite(Number(a.key.split('-')[0])) && Number(a.key.split('-')[0]) > 0);
}

/** 조문 글이 가리키는 별표(나온 순서, 겹침 없이) — 다른 법령의 별표('「…」 별표 12')는 뺀다 */
export function referencedAppendices(text: string, appendices: LawAppendix[]): LawAppendix[] {
  const out: LawAppendix[] = [];
  for (const m of text.matchAll(/(」\s*)?별표\s*(\d{1,4})(?:의(\d{1,3}))?/g)) {
    if (m[1]) continue;
    const key = `${Number(m[2])}-${Number(m[3] ?? 0)}`;
    const hit = appendices.find((a) => a.key === key);
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out;
}

function renderArticles(law: any, articleFilter: string | null, label: string) {
  let articles = toArray<ArticleRow>(law?.조문?.조문단위).filter((a) => a.조문내용);

  if (articleFilter) {
    // 편/장/절 머리글(조문여부='전문')도 뒤따르는 조문과 같은 조문번호를 갖는다.
    articles = articles.filter(
      (a) => String(a.조문번호 ?? '') === articleFilter && a.조문여부 === '조문'
    );
    if (articles.length === 0) return { error: `${label}에서 제${articleFilter}조를 찾지 못했습니다.` };
  }

  const truncated = articles.length > MAX_ARTICLES;
  const shown = truncated ? articles.slice(0, MAX_ARTICLES) : articles;
  const body = shown.map(renderArticle).filter(Boolean).join('\n\n');
  const note = truncated
    ? `\n\n[조문이 많아 앞 ${MAX_ARTICLES}개만 표시했습니다. 특정 조문은 article 인자로 지정하세요.]`
    : '';

  return { body: `${body}${note}` };
}

async function getContent(input: Record<string, unknown>): Promise<ToolResult> {
  const id = String(input.id ?? '').trim();
  if (!id) return toolError('id가 필요합니다. law_search로 먼저 조회하세요.');

  const typeKey = String(input.type ?? '법령').trim();
  const spec = RESOURCES[typeKey];
  if (!spec) {
    return toolError(`type은 ${RESOURCE_KEYS.join(', ')} 중 하나여야 합니다. (받은 값: ${typeKey})`);
  }
  if (!spec.detail) {
    return toolError(
      `${typeKey}는 본문 조회가 지원되지 않습니다. 검색 결과의 링크로 안내하세요: ${spec.publicUrl(id)}`
    );
  }

  const url =
    `${DETAIL_URL}?OC=${encodeURIComponent(LAW_API_OC)}&target=${spec.target}&type=JSON` +
    `&${spec.idParam}=${encodeURIComponent(id)}`;

  let payload: Record<string, any>;
  try {
    payload = await fetchJson(url);
  } catch (err: any) {
    return toolError(`${typeKey} 본문 조회에 실패했습니다: ${err?.message ?? '알 수 없는 오류'}`);
  }

  const rejected = lawApiRejection(payload);
  if (rejected) return toolError(rejected);
  // 조회 실패는 { "Law": "일치하는 …이 없습니다" } 형태의 문자열로 온다
  if (typeof payload.Law === 'string') {
    return toolError(`${typeKey} 본문 조회 실패: ${payload.Law.trim()}`);
  }

  const source = { title: typeKey, url: spec.publicUrl(id) };
  const articleFilter = input.article == null ? null : String(input.article).trim() || null;

  // ── 법령: 조문단위 → 항 → 호 계층 ──
  if (typeKey === '법령') {
    const law = payload['법령'];
    const basic = law?.['기본정보'] ?? {};
    const name = String(basic['법령명_한글'] ?? typeKey);
    const enforced = formatDate(String(basic['시행일자'] ?? ''));

    if (!law?.조문) return toolError(`${typeKey} 본문을 찾지 못했습니다. (id: ${id})`);

    const head = `${name}${enforced ? ` (시행 ${enforced})` : ''}`;
    const appendixFilter = input.appendix == null ? null : String(input.appendix).trim() || null;
    if (appendixFilter) {
      const key = appendixKey(appendixFilter);
      const found = key ? lawAppendices(law).find((a) => a.key === key) : undefined;
      if (!found) return toolError(`${name}에서 별표 ${appendixFilter}을(를) 찾지 못했습니다. 있는 별표: ${lawAppendices(law).map((a) => a.label).join(', ') || '없음'}`);
      return { content: `${head}\n\n${found.text}`, sources: [{ ...source, title: name }] };
    }

    const rendered = renderArticles(law, articleFilter, name);
    if ('error' in rendered) return toolError(rendered.error!);

    // 조문 하나를 물었고 그 조문이 별표를 가리키면 별표 본문도 싣는다(2026-12-13 — 여비 일비처럼 금액이 별표에만 있어
    // '별표 2에 따라'까지만 보고 답하지 못했다). 둘까지, 별표마다 APPENDIX_MAX자
    const extras = articleFilter ? referencedAppendices(rendered.body ?? '', lawAppendices(law)).slice(0, 2) : [];
    return {
      content: [head, rendered.body, ...extras.map((a) => a.text)].join('\n\n'),
      sources: [{ ...source, title: name }],
    };
  }

  // ── 자치법규: 구조가 법령과 다르다 ──
  // 조문은 `조문.조` 배열이고 항목은 { 조문번호, 조제목, 조내용 }이다.
  // 법령처럼 항/호로 나뉘지 않고 조내용에 전체 문장이 들어 있다.
  // 조문번호는 "000100"(제1조), "000300"(제3조)처럼 조4자리+항2자리 형식이다.
  if (typeKey === '자치법규') {
    const law = payload['LawService'];
    const basic = law?.['자치법규기본정보'] ?? {};
    const name = String(basic['자치법규명'] ?? typeKey);
    const enforced = formatDate(String(basic['시행일자'] ?? ''));

    let articles = toArray<any>(law?.['조문']?.['조']).filter((a) => a?.조내용);
    if (articles.length === 0) {
      return toolError(`${name}의 조문을 찾지 못했습니다.`);
    }

    if (articleFilter) {
      const wanted = Number(articleFilter);
      articles = articles.filter((a) => {
        const raw = toArray(a.조문번호)[0];
        return raw ? Number(String(raw).slice(0, 4)) === wanted : false;
      });
      if (articles.length === 0) {
        return toolError(`${name}에서 제${articleFilter}조를 찾지 못했습니다.`);
      }
    }

    const truncated = articles.length > MAX_ARTICLES;
    const shown = truncated ? articles.slice(0, MAX_ARTICLES) : articles;
    const body = shown
      .map((a) => toArray(a.조내용).join('\n').trim())
      .filter(Boolean)
      .join('\n\n');
    const note = truncated
      ? `\n\n[조문이 많아 앞 ${MAX_ARTICLES}개만 표시했습니다. 특정 조문은 article 인자로 지정하세요.]`
      : '';

    return {
      content: `${name}${enforced ? ` (시행 ${enforced})` : ''}\n\n${body}${note}`,
      sources: [{ ...source, title: name }],
    };
  }

  // ── 행정규칙 ──
  if (typeKey === '행정규칙') {
    const svc = payload['AdmRulService'] ?? {};
    const basic = svc['행정규칙기본정보'] ?? {};
    const name = String(basic['행정규칙명'] ?? typeKey);

    const sections = toArray<any>(svc['조문']?.['조문단위'] ?? svc['조문내용']);
    const body = sections
      .map((s) => (typeof s === 'string' ? s : toArray(s?.조문내용).join('\n')))
      .join('\n')
      .trim();

    const attachments = toArray<any>(svc['별표']?.['별표단위'])
      .map((b) => `[별표] ${b?.별표제목 ?? ''}\n${toArray(b?.별표내용).flat().join('\n')}`)
      .join('\n\n');

    const content = [body, attachments].filter(Boolean).join('\n\n');
    if (!content) {
      // 본문 글 없이 첨부파일(한글·PDF)로만 주는 행정규칙이 있다 — '지방자치단체 입찰 및 계약집행기준' 등(2026-12-13).
      // 지어내지 않고 원문 주소와 첨부파일 이름을 알려 사람이 원문에서 확인하게 한다
      // 앱의 조회 실패 알림은 200자에서 자르므로 원문 주소를 앞에, 긴 내려받기 링크는 뺀다(원문 화면에서 받는다)
      const fileNames = toArray<string>(svc['첨부파일']?.['첨부파일명']).map(String).filter(Boolean);
      return toolError(fileNames.length
        ? `${name}의 본문은 법제처가 첨부파일로만 제공해 읽지 못했습니다 — 원문에서 확인하세요: ${spec.publicUrl(id)} (첨부: ${fileNames.join(', ')})`
        : `${name}의 본문을 추출하지 못했습니다. 원문에서 확인하세요: ${spec.publicUrl(id)}`);
    }

    return { content: `${name}\n\n${content}`, sources: [{ ...source, title: name }] };
  }

  // ── 판례 ──
  // 응답은 PrecService 봉투이고 본문에 <br/> 태그가 섞여 온다.
  // 기본 OC('test')로는 거부되므로, 봉투가 없으면 공개 링크로 안내한다.
  if (typeKey === '판례') {
    const prec = payload['PrecService'];
    if (!prec || typeof prec === 'string') {
      return toolError(
        `판례 본문 조회 권한이 없습니다(LAW_API_OC 확인). 링크로 안내하세요: ${spec.publicUrl(id)}`
      );
    }

    const title = String(prec['사건명'] ?? typeKey);
    const head = [
      `${prec['법원명'] ?? '-'} ${formatDate(String(prec['선고일자'] ?? ''))} ${prec['선고'] ?? ''} ${prec['사건번호'] ?? ''}`.trim(),
      `${prec['사건종류명'] ?? ''} ${prec['판결유형'] ?? ''}`.trim(),
    ].filter(Boolean);

    // 판시사항·판결요지가 핵심이고 판례내용은 전문이라 길다.
    // 앞의 것들을 먼저 싣고 전문은 남는 분량만큼만 붙인다.
    const summary = [
      section('판시사항', prec['판시사항']),
      section('판결요지', prec['판결요지']),
      section('참조조문', prec['참조조문']),
      section('참조판례', prec['참조판례']),
    ]
      .filter(Boolean)
      .join('\n\n');

    const full = stripTags(toArray(prec['판례내용']).flat().join('\n'));
    const room = MAX_PREC_CHARS - summary.length;
    let bodyText = '';
    if (full && room > 500) {
      const cut = full.length > room;
      bodyText = `\n\n[전문]\n${cut ? `${full.slice(0, room)}\n…(이하 생략, 전문은 링크 참조)` : full}`;
    } else if (full) {
      bodyText = '\n\n(전문은 길어 생략했습니다. 링크를 참조하세요.)';
    }

    const content = [head.join('\n'), summary].filter(Boolean).join('\n\n') + bodyText;
    return { content: `${title}\n\n${content}`.trim(), sources: [{ ...source, title }] };
  }

  // ── 법령해석례 ──
  const expc = payload['ExpcService'] ?? {};
  const title = String(expc['안건명'] ?? typeKey);
  const content = [
    `안건번호: ${expc['안건번호'] ?? '-'} / 회신일자: ${formatDate(String(expc['해석일자'] ?? ''))}`,
    `회신기관: ${expc['해석기관명'] ?? '-'} / 질의기관: ${expc['질의기관명'] ?? '-'}`,
    '',
    '[질의요지]',
    toArray(expc['질의요지']).flat().join('\n'),
    '',
    '[회답 이유]',
    toArray(expc['이유']).flat().join('\n'),
  ]
    .join('\n')
    .trim();

  return { content: `${title}\n\n${content}`, sources: [{ ...source, title }] };
}

// ── 앱 단계 전용: 검색 → 본문 ────────────────────────────────

/** 이름 비교용 — 공백·가운뎃점 차이를 무시한다 */
const sameName = (a: string, b: string) => a.replace(/[\s·ㆍ]/g, '') === b.replace(/[\s·ㆍ]/g, '');

/**
 * 입력형 앱의 '본문 가져오기' 단계(2026-11-04) — 검색해 **이름이 같은 결과**(없으면 첫 결과)의 본문을 읽는다.
 * 모델이 고르는 도구가 아니라 `tools`에 넣지 않는다(대화 도구 목록은 그대로). 어느 결과를 골랐는지와 다른 결과를 글 머리·끝에 적어
 * 엉뚱한 법령을 집었을 때 사람이 알아보게 한다. 조문 번호를 주면 그 조만
 */
export async function readFirstLawHit(input: { query: string; type: '법령' | '자치법규' | '행정규칙' | '법령해석례'; article?: string }): Promise<ToolResult> {
  const query = input.query.trim();
  if (!query) return toolError('검색어가 필요합니다.');
  const found = await searchRows(query, input.type, 5);
  if ('content' in found) return found;
  const { spec, rows } = found;
  const withId = rows.filter((row) => row[spec.idField]);
  if (withId.length === 0) return toolError(`"${query}"에 해당하는 ${input.type}을(를) 찾지 못했습니다.`);
  const exact = withId.find((row) => sameName(row[spec.titleField] ?? '', query));
  const chosen = exact ?? withId[0];
  // 조문 번호는 법령·자치법규만 — 행정규칙·해석례는 본문 전체(2026-11-12)
  const article = input.article && (input.type === '법령' || input.type === '자치법규') ? input.article : undefined;
  const content = await getContent({ id: chosen[spec.idField], type: input.type, ...(article ? { article } : {}) });
  if (content.isError) return content;
  const others = withId.filter((row) => row !== chosen).map((row) => row[spec.titleField]).filter(Boolean);
  return {
    content:
      `[${input.type} 본문 — 검색어 "${query}" · ${exact ? '이름이 같은 결과' : '첫 검색 결과(이름이 같은 결과 없음 — 맞는 자료인지 확인)'}]\n` +
      content.content +
      (others.length ? `\n\n[다른 검색 결과: ${others.join(', ')}]` : ''),
    sources: content.sources,
  };
}

export const lawConnector: Connector = {
  id: 'law',
  label: CONNECTOR_LABELS.law,
  tools,
  // OC는 기본값이 있어 항상 사용 가능하다. 운영에서는 자체 OC 발급을 권장한다.
  isConfigured: () => Boolean(LAW_API_OC),
  execute(toolName, input) {
    switch (toolName) {
      case 'law_search':
        return search(input);
      case 'law_get_content':
        return getContent(input);
      default:
        return Promise.resolve(toolError(`알 수 없는 도구입니다: ${toolName}`));
    }
  },
};
