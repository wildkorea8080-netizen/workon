// src/lib/public-rules/spec.ts
// 공개 규정 가져오기(2026-12-16, 설계 docs/superpowers/specs/2026-12-16-public-regulation-import-design.md) — 순수 규칙.
//
// 공공기관·지방공기업이 국가법령정보(법제처)에 공개한 **자기 규정**을 관리자가 골라 비서 문서함에 넣는다.
// 이 파일은 아무것도 import하지 않는다(화면도 꼴과 이름표를 쓴다). 법제처 응답(`AdmRulSearch`·`AdmRulService`)을 다듬는 일만 한다.
//
// - 목록은 `소관부처명`이 고른 기관과 같은 **현행** 규정만(제목에 그 기관 이름이 들어간 남의 규정은 뺀다).
// - 본문 파일에는 담당자 이름·전화번호를 싣지 않는다(법제처 응답에는 있다 — 개인정보).
// - 출처 주소는 OC(키) 없는 공개 화면 주소로 다시 만든다(법제처는 응답의 상세 링크에 OC를 되돌려 준다).

export type PublicRuleKind = 'pi' | 'public';

/** 법제처 target → 화면 이름 */
export const PUBLIC_RULE_KINDS: Record<PublicRuleKind, string> = {
  pi: '공공기관',
  public: '지방공사·공단',
};

export function isPublicRuleKind(value: unknown): value is PublicRuleKind {
  return value === 'pi' || value === 'public';
}

/** 한 번에 넣는 규정 수 — 함수 시간 안에 별표까지 받게(화면이 묶음으로 나눠 보낸다) */
export const MAX_RULES_PER_IMPORT = 20;
/** 목록을 읽는 쪽 수(쪽마다 100건) — 한 기관이 500건을 넘는 일은 드물다 */
export const MAX_LIST_PAGES = 5;
/** 기관 이름 글자 수 */
export const ORG_NAME_MAX = 60;

export const RULE_SOURCE_PROVIDER = 'law.go.kr';
const PUBLIC_RULE_URL = 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=';
const LAW_SITE = 'https://www.law.go.kr';

export interface PublicRule {
  /** 행정규칙일련번호 — 판마다 바뀐다(본문 조회 id) */
  seq: string;
  /** 행정규칙ID — 판이 바뀌어도 같은 규정 */
  ruleId: string;
  /** 기관 이름 괄호를 뗀 규정 이름 */
  title: string;
  org: string;
  /** YYYY-MM-DD */
  effective: string | null;
  issued: string | null;
  kind: PublicRuleKind;
}

export type RuleState = 'new' | 'imported' | 'revised';

export const RULE_STATE_LABELS: Record<RuleState, string> = {
  new: '새것',
  imported: '이미 넣음',
  revised: '개정됨',
};

/** 기관 이름 비교 열쇠 — NFC, 공백·보이지 않는 글자 빼고, 앞의 법인 꼴 표시((재)·(사)·재단법인·사단법인) 뺌 */
export function orgNameKey(name: string): string {
  return String(name ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\s]/gu, '')
    .replace(/^(\((재|사|주)\)|재단법인|사단법인|주식회사)/u, '')
    .toLowerCase();
}

/** 기관 이름 입력 다듬기 — 비면 null */
export function cleanOrgName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  if (!value || value.length > ORG_NAME_MAX) return null;
  return value;
}

/** 'YYYYMMDD' → 'YYYY-MM-DD'(아니면 null) */
export function lawDate(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const s = String(raw ?? '').trim();
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (!m) return null;
  const [, y, mo, d] = m;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) return null;
  return `${y}-${mo}-${d}`;
}

function stripTags(value: string): string {
  // 검색 강조(<strong …>) 같은 진짜 태그만 — 부칙의 '<제12호, 2025.6.30.>'은 글이다
  return value.replace(/<\/?[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?>/g, '');
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join('\n');
  if (typeof value === 'number') return String(value);
  return '';
}

function list<T = unknown>(value: unknown): T[] {
  if (value == null) return [];
  return (Array.isArray(value) ? value : [value]) as T[];
}

/** 폐지된 규정 — 이름이 '(폐지)'로 시작하거나 제개정 구분이 '폐지' */
export function isAbolished(name: unknown, kind: unknown): boolean {
  return /^\s*\(\s*폐지\s*\)/.test(stripTags(text(name))) || text(kind).trim() === '폐지';
}

/** 규정 이름 — 검색 강조 태그·앞의 '(기관명)' 괄호를 뗀다 */
export function cleanRuleTitle(raw: unknown, org: string): string {
  let title = stripTags(text(raw)).replace(/\s+/g, ' ').trim();
  const head = /^\(([^)]{1,80})\)\s*/.exec(title);
  if (head && orgNameKey(head[1]) === orgNameKey(org)) title = title.slice(head[0].length).trim();
  return title || '규정';
}

/**
 * 목록 응답 → 고른 기관의 현행 규정. 같은 규정(행정규칙ID)이 둘이면 일련번호가 큰 쪽(새 판).
 * 거절·봉투 없음은 빈 목록 — 거절은 부르는 쪽이 먼저 가른다.
 */
export function parseRuleList(payload: unknown, orgName: string, kind: PublicRuleKind): { rules: PublicRule[]; total: number } {
  const envelope = (payload as { AdmRulSearch?: Record<string, unknown> } | null)?.AdmRulSearch;
  if (!envelope || typeof envelope !== 'object') return { rules: [], total: 0 };
  const total = Number(envelope.totalCnt ?? 0) || 0;
  const want = orgNameKey(orgName);
  const byRule = new Map<string, PublicRule>();
  for (const row of list<Record<string, unknown>>(envelope.admrul)) {
    if (!row || typeof row !== 'object') continue;
    if (text(row.현행연혁구분) && text(row.현행연혁구분) !== '현행') continue;
    // 법제처가 '현행'으로 두고 이름에 '(폐지)'를 붙여 둔 규정이 있다(대구교통공사 164건 중 8건 — 2026-12-16 확인)
    if (isAbolished(row.행정규칙명, row.제개정구분명)) continue;
    const org = text(row.소관부처명).trim();
    if (!org || orgNameKey(org) !== want) continue;
    const seq = text(row.행정규칙일련번호).trim();
    const ruleId = text(row.행정규칙ID).trim() || seq;
    if (!/^\d{1,20}$/.test(seq) || !/^\d{1,20}$/.test(ruleId)) continue;
    const rule: PublicRule = {
      seq, ruleId, org, kind,
      title: cleanRuleTitle(row.행정규칙명, org),
      effective: lawDate(row.시행일자),
      issued: lawDate(row.발령일자),
    };
    const prev = byRule.get(ruleId);
    if (!prev || BigInt(prev.seq) < BigInt(seq)) byRule.set(ruleId, rule);
  }
  const rules = [...byRule.values()].sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  return { rules, total };
}

export interface RuleFileLink {
  /** 별표 번호('1'·'2의3') 또는 첨부 순번 */
  no: string;
  title: string;
  /** 법제처 공개 내려받기 주소(https://www.law.go.kr/LSW/flDownload.do?...) */
  url: string;
}

export interface RenderedRule {
  seq: string;
  ruleId: string;
  title: string;
  org: string;
  /** 본문 응답에는 시행일이 없는 일이 많다(공공기관 규정 — 목록에만 있음). 없으면 null */
  effective: string | null;
  issued: string | null;
  /** 폐지된 규정 — 넣지 않는다 */
  abolished: boolean;
  publicUrl: string;
  /** 본문 파일 글 — 조문이 없고 첨부로만 오는 규정이면 null */
  text: string | null;
  /** 별표 파일 */
  appendices: RuleFileLink[];
  /** 본문이 첨부로만 올 때의 첨부 파일 */
  bodyFiles: RuleFileLink[];
}

/** 법제처 파일 링크 — 이 사이트의 `/LSW/flDownload.do` 꼴만 받는다(엉뚱한 주소로 가지 않게) */
export function lawFileUrl(raw: unknown): string | null {
  const s = text(raw).trim();
  if (!/^\/LSW\/flDownload\.do\?[A-Za-z0-9=&_.-]{1,200}$/.test(s)) return null;
  return `${LAW_SITE}${s}`;
}

/** 별표 번호 — '0001'·'00' 가지 → '1'·'1의2' */
export function appendixNo(main: unknown, branch: unknown): string {
  const n = Number(text(main).trim() || '0');
  const b = Number(text(branch).trim() || '0');
  if (!Number.isFinite(n) || n <= 0) return '';
  return b > 0 ? `${n}의${b}` : String(n);
}

/** 조문 글 — 붙어 오는 항 번호(…한다.② 제1항…) 앞에서 줄을 바꾼다 */
function articleText(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').replace(/(\S)[ \t]*([①-⑳])/g, '$1\n$2').trim();
}

/** 본문 응답 → 파일 글·별표. 봉투가 없거나 조문도 첨부도 없으면 null */
export function renderRuleFile(payload: unknown, kind: PublicRuleKind): RenderedRule | null {
  const svc = (payload as { AdmRulService?: Record<string, any> } | null)?.AdmRulService;
  if (!svc || typeof svc !== 'object') return null;
  const basic = (svc.행정규칙기본정보 ?? {}) as Record<string, unknown>;
  const org = text(basic.소관부처명).trim();
  const seq = text(basic.행정규칙일련번호).trim();
  const ruleId = text(basic.행정규칙ID).trim() || seq;
  if (!/^\d{1,20}$/.test(seq)) return null;
  const title = cleanRuleTitle(basic.행정규칙명, org);
  const effective = lawDate(basic.시행일자);
  const issued = lawDate(basic.발령일자);
  const publicUrl = `${PUBLIC_RULE_URL}${seq}`;

  const appendices: RuleFileLink[] = [];
  for (const a of list<Record<string, unknown>>(svc.별표?.별표단위)) {
    const url = lawFileUrl(a?.별표서식파일링크);
    if (!url) continue;
    const no = appendixNo(a?.별표번호, a?.별표가지번호);
    const kindLabel = text(a?.별표구분).trim() || '별표';
    appendices.push({ no, title: `${kindLabel}${no ? ` ${no}` : ''} ${stripTags(text(a?.별표제목)).trim()}`.trim(), url });
  }

  const articles = list(svc.조문내용).map((s) => articleText(stripTags(text(s)))).filter(Boolean);

  const bodyFiles: RuleFileLink[] = [];
  if (!articles.length) {
    const names = list(svc.첨부파일?.첨부파일명).map((n) => stripTags(text(n)).trim());
    list(svc.첨부파일?.첨부파일링크).forEach((link, i) => {
      const url = lawFileUrl(link);
      if (url) bodyFiles.push({ no: String(i + 1), title: names[i] || `${title} 첨부 ${i + 1}`, url });
    });
    if (!bodyFiles.length) return null;
  }

  let body: string | null = null;
  if (articles.length) {
    // 머리는 두 줄 — 규정 이름(기관) 한 줄, 시행일·출처를 문장 한 줄. NODA가 첫 줄을 맨 위 위치로 쓰므로
    // '기관: …' 같은 줄을 따로 두면 근거 칩이 '기관: ○○ › 제5조'가 된다(2026-12-16 시험 보관함으로 확인)
    const meta = [
      effective ? `시행일 ${effective}` : '', issued ? `발령일 ${issued}` : '', text(basic.발령번호).trim() ? `발령번호 ${text(basic.발령번호).trim()}` : '', text(basic.제개정구분명).trim(),
    ].filter(Boolean).join(', ');
    const head = `${title} (${org})\n${meta ? `${meta}. ` : ''}출처: 국가법령정보센터 ${PUBLIC_RULE_URL}${seq}`;
    const addenda = list(svc.부칙?.부칙내용).map((s) => articleText(stripTags(text(s)))).filter(Boolean);
    const parts = [head, articles.join('\n\n')];
    if (addenda.length) parts.push(`[부칙]\n${addenda.join('\n\n')}`);
    if (appendices.length) parts.push(`[별표]\n${appendices.map((a) => `${a.title} — 별도 파일`).join('\n')}`);
    body = parts.join('\n\n') + '\n';
  }

  return { seq, ruleId, title, org, effective, issued, abolished: isAbolished(basic.행정규칙명, basic.제개정구분명), publicUrl, text: body, appendices, bodyFiles };
}

export interface RuleSource {
  provider: typeof RULE_SOURCE_PROVIDER;
  target: PublicRuleKind;
  ruleId: string;
  seq: string;
  effective: string | null;
  /** 별표·첨부 파일이면 그 번호 — 본문 파일은 없음 */
  file?: string;
}

/** 문서 `metadata.source` 읽기 — 공개 규정에서 온 문서가 아니면 null */
export function sourceOf(metadata: unknown): RuleSource | null {
  const src = (metadata as { source?: Record<string, unknown> } | null)?.source;
  if (!src || typeof src !== 'object' || src.provider !== RULE_SOURCE_PROVIDER) return null;
  if (!isPublicRuleKind(src.target)) return null;
  const ruleId = typeof src.ruleId === 'string' ? src.ruleId : '';
  const seq = typeof src.seq === 'string' ? src.seq : '';
  if (!/^\d{1,20}$/.test(ruleId) || !/^\d{1,20}$/.test(seq)) return null;
  return {
    provider: RULE_SOURCE_PROVIDER,
    target: src.target,
    ruleId,
    seq,
    effective: typeof src.effective === 'string' ? src.effective : null,
    ...(typeof src.file === 'string' && src.file ? { file: src.file } : {}),
  };
}

/** 이미 넣은 공개 규정(지금 판, 본문 파일) — 이 규정의 상태 */
export function ruleStatus(rule: Pick<PublicRule, 'ruleId' | 'seq'>, imported: { ruleId: string; seq: string }[]): RuleState {
  const mine = imported.filter((d) => d.ruleId === rule.ruleId);
  if (!mine.length) return 'new';
  return mine.some((d) => d.seq === rule.seq) ? 'imported' : 'revised';
}

/** 파일 이름 — 못 쓰는 글자를 빼고 80자, 확장자를 붙인다 */
export function safeFileName(name: string, ext: string): string {
  const base = String(name ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/[\\/:*?"<>|[\]]/g, ' ')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\-\s]+/, '')
    .slice(0, 80)
    .trim() || '규정';
  return `${base}.${ext.replace(/^\./, '')}`;
}

/** 내려받은 파일 이름(Content-Disposition)의 확장자 — 받는 형식만 */
export function fileExtension(name: string): 'hwp' | 'hwpx' | 'pdf' | 'docx' | 'xlsx' | null {
  const m = /\.([A-Za-z0-9]{2,5})$/.exec(String(name ?? '').trim());
  const ext = m?.[1]?.toLowerCase();
  return ext === 'hwp' || ext === 'hwpx' || ext === 'pdf' || ext === 'docx' || ext === 'xlsx' ? ext : null;
}
