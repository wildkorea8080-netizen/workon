/**
 * 조달청 나라장터 입찰공고 커넥터.
 *
 * API 계약 (공공데이터포털 + 실제 호출로 확인):
 *   GET https://apis.data.go.kr/1230000/ad/BidPublicInfoService/{오퍼레이션}
 *       ?serviceKey=&pageNo=&numOfRows=&type=json
 *       &inqryDiv=1&inqryBgnDt=YYYYMMDDHHmm&inqryEndDt=YYYYMMDDHHmm&bidNtceNm=
 *   → { response: { header: { resultCode, resultMsg },
 *                   body: { totalCount, items: [...] } } }
 *
 * 경로의 `ad/` 접두사 주의: 이게 없으면 NO_OPENAPI_SERVICE_ERROR가 난다.
 * (공공데이터포털 문서에는 End Point가 접두사 없이 적혀 있어 실제 호출로 확인했다.)
 *
 * 오퍼레이션이 업무구분(물품/용역/공사/외자)별로 나뉘어 있어 구분을 지정해야
 * 정상 응답을 받는다.
 */

import { CONNECTOR_LABELS } from '@/lib/connector-labels';
import { G2B_API_KEY } from '@/lib/config';
import { kstDay } from '@/lib/kst-time';
import { weekdayOf } from '@/lib/today-prompt';
import {
  fetchJson,
  toArray,
  toolError,
  type Connector,
  type ToolDefinition,
  type ToolResult,
} from './types';

const BASE_URL = 'https://apis.data.go.kr/1230000/ad/BidPublicInfoService';

/** 업무구분별 오퍼레이션 — 전부 실제 호출로 존재를 확인했다 */
const OPERATIONS: Record<string, { op: string; label: string }> = {
  물품: { op: 'getBidPblancListInfoThngPPSSrch', label: '물품' },
  용역: { op: 'getBidPblancListInfoServcPPSSrch', label: '용역' },
  공사: { op: 'getBidPblancListInfoCnstwkPPSSrch', label: '공사' },
  외자: { op: 'getBidPblancListInfoFrgcptPPSSrch', label: '외자' },
};

const MAX_RESULTS = 30;
const DEFAULT_DAYS = 7;

interface BidRow {
  bidNtceNo?: string;
  bidNtceOrd?: string;
  bidNtceNm?: string;
  ntceInsttNm?: string;
  dminsttNm?: string;
  bidNtceDt?: string;
  bidClseDt?: string;
  presmptPrce?: string;
  bidNtceDtlUrl?: string;
  bidMethdNm?: string;
  cntrctCnclsMthdNm?: string;
}

interface G2BResponse {
  response?: {
    header?: { resultCode?: string; resultMsg?: string };
    body?: { totalCount?: number; items?: BidRow | BidRow[] };
  };
  /**
   * 게이트웨이 단계 오류는 전혀 다른 봉투로 온다 (HTTP 403 + 이 구조).
   * 이걸 인식하지 못하면 items가 없어 "결과 없음"으로 잘못 보고하게 된다.
   */
  OpenAPI_ServiceResponse?: {
    cmmMsgHeader?: { errMsg?: string; returnAuthMsg?: string; returnReasonCode?: string };
  };
  /** 입력 오류(조회 기간 7일 이상 등)는 또 다른 봉투로 온다 — HTTP 200 + 이 구조 */
  'nkoneps.com.response.ResponseError'?: { header?: { resultCode?: string; resultMsg?: string } };
}

/** 나라장터는 YYYYMMDDHHmm 형식을 쓴다 */
function toDateTime(date: Date, endOfDay = false) {
  // 한국 날짜로(서버는 UTC — 오전 9시 전에는 어제가 되어 오늘 공고가 검색 범위에서 빠졌다, 2026-11-06)
  const ymd = kstDay(date).replace(/-/g, '');
  return `${ymd}${endOfDay ? '2359' : '0000'}`;
}

function formatMoney(value?: string) {
  const n = Number(value);
  if (!value || Number.isNaN(n) || n === 0) return null;
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억원`;
  if (n >= 10_000) return `${Math.round(n / 10_000).toLocaleString()}만원`;
  return `${n.toLocaleString()}원`;
}

/**
 * 'YYYY-MM-DD(요) HH:mm' — 요일을 프로그램이 붙인다(2026-12-13 — 날짜만 주면 모델이 마감 '12월 18일(목)'처럼 요일을 틀리게 붙였다)
 */
export function formatDateTime(value?: string) {
  if (!value) return '-';
  // API는 'YYYY-MM-DD HH:mm:ss' 또는 'YYYYMMDDHHmm'을 섞어 준다
  let ymd: string;
  let hm: string;
  if (value.includes('-')) {
    ymd = value.slice(0, 10);
    hm = value.slice(11, 16);
  } else if (value.length >= 12) {
    ymd = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
    hm = `${value.slice(8, 10)}:${value.slice(10, 12)}`;
  } else {
    return value;
  }
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const day = m ? `${ymd}(${weekdayOf(Number(m[1]), Number(m[2]), Number(m[3]))})` : ymd;
  return hm ? `${day} ${hm}` : day;
}

const tools: ToolDefinition[] = [
  {
    name: 'g2b_search_bids',
    description:
      '조달청 나라장터에서 공공기관 입찰공고를 검색한다. 물품·용역·공사·외자 구분별로 조회하며, ' +
      '공고명 키워드와 기간으로 좁힐 수 있다. 공고기관, 마감일시, 추정가격, 공고 원문 링크를 돌려준다.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: "업무구분: '물품' | '용역' | '공사' | '외자'. 기본값 '용역'.",
        },
        keyword: { type: 'string', description: '공고명에 포함된 키워드' },
        days: {
          type: 'number',
          description: `오늘을 포함해 최근 며칠간의 공고를 볼지 (기본 ${DEFAULT_DAYS}일, 최대 30일). 최근 게시된 공고부터 돌려준다`,
        },
        limit: { type: 'number', description: `가져올 건수 (기본 10, 최대 ${MAX_RESULTS})` },
      },
      required: [],
    },
  },
];

/**
 * 조회 기간 창(2026-12-13) — 나라장터는 inqryBgnDt~inqryEndDt가 **7일 이상이면** `nkoneps.com.response.ResponseError`
 * 07 '입력범위값 초과 에러'로 거절한다(실제 호출: 6일 23시간 59분은 되고 꼭 7일은 거절). 예전엔 '7일 전 00:00 ~ 오늘 23:59'(거의 8일)로
 * 불러 **기본 7일 검색이 늘 실패**했고, 그 봉투를 몰라 '조건에 맞는 건이 없습니다'로 답했다. 한국 날짜로 오늘을 포함한 `days`일을
 * 7일(달력 날짜)씩 끊어 최근 창부터 돌려준다
 */
export function bidWindows(days: number, now: Date = new Date()): { bgn: string; end: string }[] {
  const DAY = 86_400_000;
  const windows: { bgn: string; end: string }[] = [];
  for (let offset = 0; offset < days; offset += 7) {
    const span = Math.min(7, days - offset);
    const endDay = new Date(now.getTime() - offset * DAY);
    const startDay = new Date(now.getTime() - (offset + span - 1) * DAY);
    windows.push({ bgn: toDateTime(startDay), end: toDateTime(endDay, true) });
  }
  return windows;
}

/** 나라장터가 응답에 실은 오류 — 게이트웨이 봉투·입력 오류 봉투·본 응답 머리. 없으면 null */
function bidError(payload: G2BResponse): string | null {
  const gateway = payload.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (gateway?.errMsg) {
    const detail = gateway.returnAuthMsg ?? gateway.errMsg;
    return `나라장터 접근 오류: ${detail}` +
      (gateway.errMsg === 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR'
        ? ' (G2B_API_KEY를 확인하세요. 공공데이터포털에서 이 서비스 활용신청이 승인돼야 합니다.)'
        : '');
  }
  const header = payload['nkoneps.com.response.ResponseError']?.header ?? payload.response?.header;
  if (header?.resultCode && header.resultCode !== '00') return `나라장터 오류(${header.resultCode}): ${header.resultMsg ?? '알 수 없는 오류'}`;
  return null;
}

/**
 * 한 창에서 가장 최근 공고 `need`건 — API는 게시 시각 오름차순이라 첫 쪽은 가장 오래된 공고다(2026-12-13 — 예전엔 '최근'을 물어도
 * 그 주의 가장 오래된 공고를 보였다). 첫 쪽으로 전체 건수를 알고, 넘치면 마지막 쪽(모자라면 그 앞 쪽도)을 읽어 끝의 `need`건을 최근 것부터
 */
async function newestInWindow(op: string, base: URLSearchParams, window: { bgn: string; end: string }, need: number, countOnly = false): Promise<{ rows: BidRow[]; total: number } | { error: string }> {
  const page = async (pageNo: number): Promise<{ rows: BidRow[]; total: number } | { error: string }> => {
    const params = new URLSearchParams(base);
    params.set('pageNo', String(pageNo));
    params.set('numOfRows', String(need));
    params.set('inqryBgnDt', window.bgn);
    params.set('inqryEndDt', window.end);
    let payload: G2BResponse;
    try {
      payload = await fetchJson(`${BASE_URL}/${op}?${params}`);
    } catch (err: any) {
      return { error: `나라장터 조회에 실패했습니다: ${err?.message ?? '알 수 없는 오류'}` };
    }
    const error = bidError(payload);
    if (error) return { error };
    return { rows: toArray(payload.response?.body?.items), total: Number(payload.response?.body?.totalCount) || 0 };
  };
  const first = await page(1);
  if ('error' in first) return first;
  const total = Math.max(first.total, first.rows.length);
  if (countOnly) return { rows: [], total };
  if (total <= need) return { rows: [...first.rows].reverse(), total };
  const lastPage = Math.ceil(total / need);
  const last = await page(lastPage);
  if ('error' in last) return last;
  let rows = last.rows;
  if (rows.length < need && lastPage > 1) {
    const before = lastPage - 1 === 1 ? first : await page(lastPage - 1);
    if ('error' in before) return before;
    rows = [...before.rows, ...rows];
  }
  return { rows: rows.slice(-need).reverse(), total };
}

async function searchBids(input: Record<string, unknown>): Promise<ToolResult> {
  const categoryKey = String(input.category ?? '용역').trim();
  const operation = OPERATIONS[categoryKey];
  if (!operation) {
    return toolError(
      `업무구분은 ${Object.keys(OPERATIONS).join(', ')} 중 하나여야 합니다. (받은 값: ${categoryKey})`
    );
  }

  const limit = Math.min(Math.max(Number(input.limit) || 10, 1), MAX_RESULTS);
  const days = Math.min(Math.max(Math.floor(Number(input.days)) || DEFAULT_DAYS, 1), 30);

  const base = new URLSearchParams({
    serviceKey: G2B_API_KEY,
    type: 'json',
    inqryDiv: '1', // 1 = 공고게시일시 기준
  });
  if (input.keyword) base.set('bidNtceNm', String(input.keyword).trim());

  // 최근 창부터 — 모자란 만큼만 앞 창으로
  const rows: BidRow[] = [];
  let total = 0;
  for (const window of bidWindows(days)) {
    // 이미 다 찼으면 앞 창은 건수만(첫 쪽 1건)
    const full = rows.length >= limit;
    const got = await newestInWindow(operation.op, base, window, full ? 1 : limit, full);
    if ('error' in got) return toolError(got.error);
    total += got.total;
    if (rows.length < limit) rows.push(...got.rows.slice(0, limit - rows.length));
  }

  if (rows.length === 0) {
    return {
      content: `최근 ${days}일간 ${operation.label} 입찰공고 중 조건에 맞는 건이 없습니다.`,
      sources: [],
    };
  }

  const lines = rows.map((row, index) => {
    const price = formatMoney(row.presmptPrce);
    return [
      `${index + 1}. ${row.bidNtceNm ?? '(공고명 없음)'}`,
      `   공고기관: ${row.ntceInsttNm ?? '-'}${row.dminsttNm && row.dminsttNm !== row.ntceInsttNm ? ` / 수요기관: ${row.dminsttNm}` : ''}`,
      `   게시: ${formatDateTime(row.bidNtceDt)} / 마감: ${formatDateTime(row.bidClseDt)}`,
      price ? `   추정가격: ${price}` : null,
      row.cntrctCnclsMthdNm ? `   계약방법: ${row.cntrctCnclsMthdNm}` : null,
      `   공고번호: ${row.bidNtceNo ?? '-'}`,
    ]
      .filter(Boolean)
      .join('\n');
  });

  return {
    content: `${operation.label} 입찰공고 최근 ${rows.length}건 (최근 ${days}일 전체 ${total}건 중 최근 게시 순)\n\n${lines.join('\n\n')}`,
    sources: rows
      .filter((row) => row.bidNtceDtlUrl)
      .map((row) => ({
        title: row.bidNtceNm ?? '입찰공고',
        url: row.bidNtceDtlUrl!,
      })),
  };
}

export const g2bConnector: Connector = {
  id: 'g2b',
  label: CONNECTOR_LABELS.g2b,
  tools,
  isConfigured: () => Boolean(G2B_API_KEY),
  execute(toolName, input) {
    switch (toolName) {
      case 'g2b_search_bids':
        return searchBids(input);
      default:
        return Promise.resolve(toolError(`알 수 없는 도구입니다: ${toolName}`));
    }
  },
};
