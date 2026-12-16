// src/lib/public-rules/law-client.ts
// 공개 규정 가져오기 — 국가법령정보(법제처) 부르기. 서버 전용.
//
// 운영(Vercel)은 나가는 IP가 고정되지 않아 법제처가 거절한다('사용자 정보 검증에 실패' — 고정 IP 확보 뒤 등록하기로 정함).
// 그때는 `PublicRulesError('rejected')`로 그 까닭을 화면에 보인다. 키(OC)는 주소에만 싣고 오류 글·기록에 싣지 않는다.
import { LAW_API_OC } from '@/lib/config';
import { fetchJson } from '@/lib/connectors/types';
import { lawApiRejection } from '@/lib/connectors/law';
import { MAX_UPLOAD_BYTES } from '@/lib/file-types';
import {
  MAX_LIST_PAGES, parseRuleList, renderRuleFile, type PublicRule, type PublicRuleKind, type RenderedRule,
} from './spec';

const SEARCH_URL = 'https://www.law.go.kr/DRF/lawSearch.do';
const DETAIL_URL = 'https://www.law.go.kr/DRF/lawService.do';
const PAGE_SIZE = 100;
const FILE_TIMEOUT_MS = 20_000;

export type PublicRulesErrorCode = 'rejected' | 'unavailable' | 'not_found' | 'too_big';

export class PublicRulesError extends Error {
  constructor(public readonly code: PublicRulesErrorCode, message: string) {
    super(message);
    this.name = 'PublicRulesError';
  }
}

export const LAW_UNAVAILABLE_MESSAGE = '국가법령정보(법제처)에 지금 연결하지 못했습니다. 잠시 뒤 다시 해 주세요.';

async function lawJson(url: string): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = await fetchJson<Record<string, unknown>>(url);
  } catch {
    throw new PublicRulesError('unavailable', LAW_UNAVAILABLE_MESSAGE);
  }
  const rejected = lawApiRejection(payload);
  if (rejected) throw new PublicRulesError('rejected', rejected);
  return payload;
}

/** 그 기관의 현행 규정 — 쪽마다 100건, MAX_LIST_PAGES쪽까지 */
export async function fetchRuleList(kind: PublicRuleKind, orgName: string): Promise<{ rules: PublicRule[]; truncated: boolean }> {
  const byRule = new Map<string, PublicRule>();
  let truncated = false;
  for (let page = 1; page <= MAX_LIST_PAGES; page++) {
    const url = `${SEARCH_URL}?OC=${encodeURIComponent(LAW_API_OC)}&target=${kind}&type=JSON`
      + `&query=${encodeURIComponent(orgName)}&display=${PAGE_SIZE}&page=${page}`;
    const payload = await lawJson(url);
    const { rules, total } = parseRuleList(payload, orgName, kind);
    for (const rule of rules) {
      const prev = byRule.get(rule.ruleId);
      if (!prev || BigInt(prev.seq) < BigInt(rule.seq)) byRule.set(rule.ruleId, rule);
    }
    if (page * PAGE_SIZE >= total) break;
    if (page === MAX_LIST_PAGES) truncated = true;
  }
  const rules = [...byRule.values()].sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  return { rules, truncated };
}

/** 규정 본문 하나 */
export async function fetchRule(kind: PublicRuleKind, seq: string): Promise<RenderedRule> {
  const url = `${DETAIL_URL}?OC=${encodeURIComponent(LAW_API_OC)}&target=${kind}&type=JSON&ID=${encodeURIComponent(seq)}`;
  const payload = await lawJson(url);
  const rendered = renderRuleFile(payload, kind);
  if (!rendered) throw new PublicRulesError('not_found', '법제처에서 이 규정의 본문을 찾지 못했습니다.');
  return rendered;
}

/** 'attachment; filename="%EA%B5%AD….hwp"' → '국….hwp' */
export function dispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  const raw = (star?.[1] ?? plain?.[1] ?? '').trim().replace(/^"|"$/g, '');
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** 법제처 공개 파일(별표·첨부) 내려받기 — 이 사이트 주소만, 20초, 문서 올리기 상한까지 */
export async function downloadLawFile(url: string, fetchImpl: typeof fetch = fetch): Promise<{ bytes: Buffer; fileName: string | null }> {
  if (!url.startsWith('https://www.law.go.kr/LSW/flDownload.do?')) throw new PublicRulesError('not_found', '법제처 파일 주소가 아닙니다.');
  let response: Response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(FILE_TIMEOUT_MS), redirect: 'manual' });
  } catch {
    throw new PublicRulesError('unavailable', LAW_UNAVAILABLE_MESSAGE);
  }
  if (!response.ok) throw new PublicRulesError(response.status === 404 ? 'not_found' : 'unavailable', `법제처 파일을 받지 못했습니다(HTTP ${response.status}).`);
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > MAX_UPLOAD_BYTES) throw new PublicRulesError('too_big', '법제처 파일이 문서 올리기 상한보다 큽니다.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_UPLOAD_BYTES) throw new PublicRulesError('too_big', '법제처 파일이 문서 올리기 상한보다 큽니다.');
  if (bytes.length === 0) throw new PublicRulesError('not_found', '법제처 파일이 비어 있습니다.');
  return { bytes, fileName: dispositionFileName(response.headers.get('content-disposition')) };
}
