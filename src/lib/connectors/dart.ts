/**
 * 금융감독원 DART(전자공시) 커넥터.
 *
 * API 계약 (opendart.fss.or.kr 개발가이드 + 실제 호출로 확인):
 *   공시검색  GET https://opendart.fss.or.kr/api/list.json
 *             ?crtfc_key=&corp_code=&bgn_de=&end_de=&page_no=&page_count=
 *             → { status, message, list: [{ corp_name, corp_code, stock_code,
 *                  report_nm, rcept_no, flr_nm, rcept_dt, corp_cls }] }
 *   기업개황  GET https://opendart.fss.or.kr/api/company.json?crtfc_key=&corp_code=
 *   고유번호  GET https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key= → zip(CORPCODE.xml, 회사 약 12만 개·3.6MB)
 *
 * status='000'이 정상, 그 외는 오류 코드다 (예: '010' 등록되지 않은 인증키).
 *
 * 인용 링크는 https://dart.fss.or.kr/dsaf001/main.do?rcpNo={접수번호} 를 씁니다.
 */

import JSZip from 'jszip';
import { CONNECTOR_LABELS } from '@/lib/connector-labels';
import { DART_API_KEY } from '@/lib/config';
import { kstDay } from '@/lib/kst-time';
import {
  fetchJson,
  toArray,
  toolError,
  type Connector,
  type ToolDefinition,
  type ToolResult,
} from './types';

const LIST_URL = 'https://opendart.fss.or.kr/api/list.json';
const COMPANY_URL = 'https://opendart.fss.or.kr/api/company.json';
const VIEWER_URL = 'https://dart.fss.or.kr/dsaf001/main.do';
const CORP_CODE_URL = 'https://opendart.fss.or.kr/api/corpCode.xml';

const MAX_RESULTS = 30;

const CORP_CLASS: Record<string, string> = {
  Y: '유가증권',
  K: '코스닥',
  N: '코넥스',
  E: '기타',
};

interface DartResponse<T> {
  status?: string;
  message?: string;
  total_count?: number;
  list?: T | T[];
}

interface DisclosureRow {
  corp_name?: string;
  corp_code?: string;
  stock_code?: string;
  corp_cls?: string;
  report_nm?: string;
  rcept_no?: string;
  flr_nm?: string;
  rcept_dt?: string;
}

function formatDate(value?: string) {
  if (!value || value.length !== 8) return value ?? '';
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function toYmd(date: Date) {
  // 한국 날짜로(서버는 UTC — 오전 9시 전에는 어제가 되어 오늘 공시가 검색 범위에서 빠졌다, 2026-11-06)
  return kstDay(date).replace(/-/g, '');
}

function viewerUrl(receiptNo: string) {
  return `${VIEWER_URL}?rcpNo=${encodeURIComponent(receiptNo)}`;
}

/** DART는 HTTP 200에 status 코드로 오류를 싣는다 */
function statusError(payload: { status?: string; message?: string }): string | null {
  if (!payload.status || payload.status === '000') return null;
  if (payload.status === '013') return null; // 조회 결과 없음 — 오류가 아니다
  return `DART 오류(${payload.status}): ${payload.message ?? '알 수 없는 오류'}`;
}

const tools: ToolDefinition[] = [
  {
    name: 'dart_find_company',
    description:
      '회사 이름으로 DART 고유번호(corp_code)를 찾는다. 같은 이름이 먼저, 다음 이름이 그것으로 시작하는 회사, 그다음 이름에 든 회사 순이고 ' +
      '같은 순위에서는 상장사가 먼저다. 공시검색·기업개황은 이 고유번호로 한다.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: "회사 이름. 예: '삼성전자'. '(주)'·'주식회사'·띄어쓰기는 무시한다." },
        limit: { type: 'number', description: '가져올 건수 (기본 5, 최대 10)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'dart_search_disclosures',
    description:
      '금융감독원 DART에서 상장사·비상장사의 공시 목록을 검색한다. ' +
      '사업보고서·감사보고서·주요사항보고서 등 제출된 공시를 접수일자 기준으로 조회한다. ' +
      '특정 회사의 공시를 보려면 dart_find_company로 회사 이름에서 고유번호(corp_code)를 먼저 찾는다.',
    inputSchema: {
      type: 'object',
      properties: {
        corp_code: {
          type: 'string',
          description: '회사 고유번호 8자리. 생략하면 전체 회사를 대상으로 한다.',
        },
        bgn_de: { type: 'string', description: '검색 시작일 YYYYMMDD. 생략 시 최근 30일.' },
        end_de: { type: 'string', description: '검색 종료일 YYYYMMDD. 생략 시 오늘.' },
        limit: { type: 'number', description: `가져올 건수 (기본 10, 최대 ${MAX_RESULTS})` },
      },
      required: [],
    },
  },
  {
    name: 'dart_get_company',
    description:
      'DART 고유번호(corp_code)로 기업 개황을 조회한다. 회사명, 종목코드, 대표자, 업종, 주소, 결산월 등을 돌려준다.',
    inputSchema: {
      type: 'object',
      properties: {
        corp_code: { type: 'string', description: '회사 고유번호 8자리' },
      },
      required: ['corp_code'],
    },
  },
];

async function searchDisclosures(input: Record<string, unknown>): Promise<ToolResult> {
  const limit = Math.min(Math.max(Number(input.limit) || 10, 1), MAX_RESULTS);

  const today = new Date();
  const monthAgo = new Date(today.getTime() - 30 * 86400000);
  const bgn = String(input.bgn_de ?? toYmd(monthAgo)).trim();
  const end = String(input.end_de ?? toYmd(today)).trim();

  const params = new URLSearchParams({
    crtfc_key: DART_API_KEY,
    bgn_de: bgn,
    end_de: end,
    page_no: '1',
    page_count: String(limit),
  });
  if (input.corp_code) params.set('corp_code', String(input.corp_code).trim());

  let payload: DartResponse<DisclosureRow>;
  try {
    payload = await fetchJson(`${LIST_URL}?${params}`);
  } catch (err: any) {
    return toolError(`DART 공시검색에 실패했습니다: ${err?.message ?? '알 수 없는 오류'}`);
  }

  const error = statusError(payload);
  if (error) return toolError(error);

  const rows = toArray(payload.list);
  if (rows.length === 0) {
    return { content: `${formatDate(bgn)} ~ ${formatDate(end)} 기간에 해당하는 공시가 없습니다.`, sources: [] };
  }

  const lines = rows.map((row, index) =>
    [
      `${index + 1}. ${row.report_nm?.trim() || '(보고서명 없음)'}`,
      `   회사: ${row.corp_name ?? '-'} (${CORP_CLASS[row.corp_cls ?? ''] ?? '구분없음'}${row.stock_code ? `, ${row.stock_code}` : ''})`,
      `   접수일: ${formatDate(row.rcept_dt)} / 제출인: ${row.flr_nm ?? '-'}`,
      `   고유번호(corp_code): ${row.corp_code ?? '-'} / 접수번호: ${row.rcept_no ?? '-'}`,
    ].join('\n')
  );

  return {
    content: `공시 검색 결과 ${rows.length}건 (전체 ${payload.total_count ?? rows.length}건, ${formatDate(bgn)} ~ ${formatDate(end)})\n\n${lines.join('\n\n')}`,
    sources: rows
      .filter((row) => row.rcept_no)
      .map((row) => ({
        title: `${row.corp_name ?? ''} ${row.report_nm?.trim() ?? ''}`.trim(),
        url: viewerUrl(row.rcept_no!),
      })),
  };
}

// ── 회사 이름 → 고유번호(2026-12-13) ──
// 예전엔 이름에서 고유번호를 찾는 길이 없어(기업개황도 고유번호가 필요) 특정 회사의 공시를 볼 수 없었다.
// DART 고유번호 파일을 받아 한 서버에 12시간 기억한다(약 1초·이름·번호·종목코드만 남김)

export interface DartCorp { code: string; name: string; stock: string }
const CORP_LIST_TTL_MS = 12 * 60 * 60 * 1000;
let corpList: { at: number; list: DartCorp[] } | null = null;
let corpListLoading: Promise<DartCorp[]> | null = null;

/** CORPCODE.xml → 회사 목록 */
export function parseCorpCodeXml(xml: string): DartCorp[] {
  const out: DartCorp[] = [];
  const decode = (v: string) => v.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();
  for (const m of xml.matchAll(/<list>([\s\S]*?)<\/list>/g)) {
    const code = m[1].match(/<corp_code>([^<]*)<\/corp_code>/)?.[1]?.trim();
    const name = m[1].match(/<corp_name>([^<]*)<\/corp_name>/)?.[1];
    if (!code || !name) continue;
    out.push({ code, name: decode(name), stock: decode(m[1].match(/<stock_code>([^<]*)<\/stock_code>/)?.[1] ?? '') });
  }
  return out;
}

/** 비교용 이름 — 띄어쓰기·(주)·주식회사·대소문자 무시 */
export function corpNameKey(name: string): string {
  return name.normalize('NFC').replace(/\(주\)|㈜|주식회사|\s+/g, '').toLowerCase();
}

/** 이름으로 고르기 — 같음 → 시작 → 포함, 같은 순위면 상장사 먼저·짧은 이름 먼저 */
export function findCorps(list: DartCorp[], name: string, limit: number): DartCorp[] {
  const key = corpNameKey(name);
  if (!key) return [];
  const rank = (c: DartCorp) => {
    const k = corpNameKey(c.name);
    return k === key ? 0 : k.startsWith(key) ? 1 : k.includes(key) ? 2 : -1;
  };
  return list
    .map((c) => ({ c, r: rank(c) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || Number(!a.c.stock) - Number(!b.c.stock) || a.c.name.length - b.c.name.length)
    .slice(0, limit)
    .map((x) => x.c);
}

async function loadCorpList(): Promise<DartCorp[]> {
  if (corpList && Date.now() - corpList.at < CORP_LIST_TTL_MS) return corpList.list;
  if (!corpListLoading) {
    corpListLoading = (async () => {
      const res = await fetch(`${CORP_CODE_URL}?crtfc_key=${encodeURIComponent(DART_API_KEY)}`, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      // 키 오류 등은 zip이 아니라 JSON·XML 글로 온다
      if (buf[0] !== 0x50 || buf[1] !== 0x4b) {
        const text = buf.toString('utf8');
        const status = text.match(/<status>(\d+)<\/status>|"status"\s*:\s*"(\d+)"/);
        const message = text.match(/<message>([^<]*)<\/message>|"message"\s*:\s*"([^"]*)"/);
        throw new Error(`DART 오류(${status?.[1] ?? status?.[2] ?? '?'}): ${message?.[1] ?? message?.[2] ?? '고유번호 파일을 받지 못했습니다'}`);
      }
      const zip = await JSZip.loadAsync(buf);
      const file = Object.values(zip.files).find((f) => /\.xml$/i.test(f.name));
      if (!file) throw new Error('고유번호 파일에 XML이 없습니다');
      const list = parseCorpCodeXml(await file.async('string'));
      if (!list.length) throw new Error('고유번호 파일이 비어 있습니다');
      corpList = { at: Date.now(), list };
      return list;
    })().finally(() => { corpListLoading = null; });
  }
  return corpListLoading;
}

async function findCompany(input: Record<string, unknown>): Promise<ToolResult> {
  const name = String(input.name ?? '').trim();
  if (!corpNameKey(name)) return toolError('찾을 회사 이름(name)이 필요합니다.');
  const limit = Math.min(Math.max(Number(input.limit) || 5, 1), 10);
  let list: DartCorp[];
  try {
    list = await loadCorpList();
  } catch (err: any) {
    return toolError(`DART 회사 목록을 받지 못했습니다: ${err?.message ?? '알 수 없는 오류'}`);
  }
  const found = findCorps(list, name, limit);
  if (!found.length) return { content: `'${name}'에 맞는 회사를 DART에서 찾지 못했습니다. 이름을 줄이거나 다른 표기로 찾아 보세요.`, sources: [] };
  const lines = found.map((c, i) => `${i + 1}. ${c.name} — 고유번호(corp_code): ${c.code} / ${c.stock ? `종목코드 ${c.stock}` : '비상장'}`);
  return { content: `'${name}' 회사 ${found.length}곳\n\n${lines.join('\n')}`, sources: [] };
}

async function getCompany(input: Record<string, unknown>): Promise<ToolResult> {
  const corpCode = String(input.corp_code ?? '').trim();
  if (!corpCode) return toolError('회사 고유번호(corp_code)가 필요합니다.');

  const params = new URLSearchParams({ crtfc_key: DART_API_KEY, corp_code: corpCode });

  let payload: DartResponse<never> & Record<string, any>;
  try {
    payload = await fetchJson(`${COMPANY_URL}?${params}`);
  } catch (err: any) {
    return toolError(`DART 기업개황 조회에 실패했습니다: ${err?.message ?? '알 수 없는 오류'}`);
  }

  const error = statusError(payload);
  if (error) return toolError(error);

  const name = payload.corp_name ?? '(회사명 없음)';
  const fields: [string, unknown][] = [
    ['영문명', payload.corp_name_eng],
    ['종목코드', payload.stock_code],
    ['대표자', payload.ceo_nm],
    ['법인구분', CORP_CLASS[payload.corp_cls ?? ''] ?? payload.corp_cls],
    ['업종', payload.induty_code],
    ['설립일', formatDate(payload.est_dt)],
    ['결산월', payload.acc_mt ? `${payload.acc_mt}월` : undefined],
    ['주소', payload.adres],
    ['홈페이지', payload.hm_url],
  ];

  const body = fields
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');

  return {
    content: `${name}\n\n${body}`,
    sources: [
      {
        title: `${name} 전자공시`,
        url: `https://dart.fss.or.kr/dsab007/main.do?textCrpNm=${encodeURIComponent(name)}`,
      },
    ],
  };
}

export const dartConnector: Connector = {
  id: 'dart',
  label: CONNECTOR_LABELS.dart,
  tools,
  isConfigured: () => Boolean(DART_API_KEY),
  execute(toolName, input) {
    switch (toolName) {
      case 'dart_search_disclosures':
        return searchDisclosures(input);
      case 'dart_get_company':
        return getCompany(input);
      case 'dart_find_company':
        return findCompany(input);
      default:
        return Promise.resolve(toolError(`알 수 없는 도구입니다: ${toolName}`));
    }
  },
};
