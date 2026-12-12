// src/lib/sso-link-spec.ts
// 그룹웨어 링크 로그인(2026-12-11, 0141) — 토큰 꼴·풀기·부서·도메인·동의 문구. DB·저장소를 모른다(순수 — node:crypto만).
// 설계 docs/superpowers/specs/2026-12-11-groupware-link-login-design.md 6절 · 그룹웨어 개발자용 규격 docs/GROUPWARE_LINK_LOGIN.md
//
// 토큰 = base64url( 0x01 ‖ IV 12바이트 ‖ 암호문 ‖ 태그 16바이트 ), AES-256-GCM, AAD = 기관 경로(slug)의 UTF-8.
// 평문 = JSON { sub, email, name, dept?, iat(초), jti }. iat가 180초 넘게 지났거나 60초 넘게 앞서면 거절, jti는 기관마다 한 번만(DB가 셈).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { cleanGroupValue, groupDepartment, type SsoGroupMapping } from '@/lib/org-sso-spec';

export const LINK_TOKEN_VERSION = 0x01;
export const LINK_KEY_BYTES = 32;
export const LINK_MAX_AGE_S = 180;
export const LINK_MAX_FUTURE_S = 60;
/** 토큰 글 상한 — 칸 상한(평문 약 600바이트)의 넉넉한 몇 배. 넘으면 풀어 보지도 않는다 */
export const LINK_TOKEN_MAX_CHARS = 4000;
/** 링크로 들어온 세션 — 근무일 하루. 퇴사로 그룹웨어 계정이 막히면 늦어도 다음 날 끝난다 */
export const LINK_SESSION_MAX_AGE_S = 12 * 60 * 60;
/** org_sso_subjects의 발급자 자리(OIDC 발급자 주소와 겹치지 않는 이름) */
export const LINK_ISSUER = 'workon-link';
/** 대기(동의 기다림) 쿠키 — 10분 */
export const SSO_PENDING_COOKIE = 'workon_sso_pending';
export const SSO_PENDING_TTL_MS = 10 * 60 * 1000;

/** 동의 문구의 판 — 문구를 바꾸면 올린다(다음 링크 로그인 때 다시 받는다) */
export const LINK_CONSENT_VERSION = '2026-12-11';
export const LINK_CONSENT = {
  title: '그룹웨어 정보 제공 동의',
  items: '사번(그룹웨어 사용자 ID), 이메일, 이름, 부서',
  purpose: 'WORKON 로그인과 소속 부서 맞추기',
  retention: 'WORKON 계정을 탈퇴 처리할 때까지',
  refuse: '동의하지 않으면 그룹웨어 링크로 들어올 수 없습니다(계정을 만들지 않으며, 받은 정보도 저장하지 않습니다).',
} as const;

export type LinkClaims = { sub: string; email: string; name: string; dept: string | null; title: string | null; phone: string | null; iat: number; jti: string };

/** 선택 칸 직위·전화(2026-12-12) — '내 정보'와 같은 30자. 비었거나 길면 없는 것으로(로그인은 막지 않음) */
export const LINK_PROFILE_MAX = 30;
export type LinkTokenFailure = 'format' | 'version' | 'decrypt' | 'claims' | 'expired' | 'future';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const JTI = /^[A-Za-z0-9_-]{16,64}$/;
const B64URL = /^[A-Za-z0-9_-]+$/;

/** 사번·이름·부서 다듬기 — NFC·제어/보이지 않는 글자 빼기·공백 하나로 */
function cleanText(v: unknown): string {
  return typeof v === 'string' ? v.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim() : '';
}

/** 선택 한 줄 칸 — 없으면 null, 글이 아니면 'bad', 다듬어 비었거나 너무 길면 null. 꺾쇠는 뺀다(작성자 정보로 프롬프트에 실림) */
function optionalLine(v: unknown, max: number): string | null | 'bad' {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') return 'bad';
  const s = cleanText(v).replace(/[<>]/g, '').trim();
  return s && s.length <= max ? s : null;
}

/** 평문 칸 검사 — 꼴이 틀리면 null(무엇이 틀렸는지는 내보내지 않는다 — 기록에도 사번·이메일을 남기지 않으므로) */
export function parseLinkClaims(raw: unknown): LinkClaims | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const sub = cleanText(r.sub);
  const name = cleanText(r.name);
  const email = typeof r.email === 'string' ? r.email.trim().toLowerCase() : '';
  const dept = r.dept === undefined || r.dept === null ? '' : cleanText(r.dept);
  const jti = typeof r.jti === 'string' ? r.jti : '';
  const iat = r.iat;
  if (!sub || sub.length > 100) return null;
  if (!name || name.length > 50) return null;
  if (!email || email.length > 254 || !EMAIL.test(email)) return null;
  if (r.dept !== undefined && r.dept !== null && (typeof r.dept !== 'string' || dept.length > 100)) return null;
  if (!JTI.test(jti)) return null;
  if (typeof iat !== 'number' || !Number.isInteger(iat) || iat <= 0) return null;
  const title = optionalLine(r.title, LINK_PROFILE_MAX);
  const phone = optionalLine(r.phone, LINK_PROFILE_MAX);
  if (title === 'bad' || phone === 'bad') return null;
  return { sub, email, name, dept: dept || null, title, phone, iat, jti };
}

/** 토큰 풀기 — 판 번호·AAD(slug)·태그·칸 꼴·시간. 한 번만(jti)은 DB가 본다 */
export function openLinkToken(token: string, key: Buffer, slug: string, nowS: number): { ok: true; claims: LinkClaims } | { ok: false; reason: LinkTokenFailure } {
  if (typeof token !== 'string' || !token || token.length > LINK_TOKEN_MAX_CHARS || !B64URL.test(token)) return { ok: false, reason: 'format' };
  const buf = Buffer.from(token, 'base64url');
  if (buf.length < 1 + 12 + 16 + 2) return { ok: false, reason: 'format' };
  if (buf[0] !== LINK_TOKEN_VERSION) return { ok: false, reason: 'version' };
  if (key.length !== LINK_KEY_BYTES) return { ok: false, reason: 'decrypt' };
  const iv = buf.subarray(1, 13);
  const tag = buf.subarray(buf.length - 16);
  const body = buf.subarray(13, buf.length - 16);
  let text: string;
  try {
    const d = createDecipheriv('aes-256-gcm', key, iv);
    d.setAAD(Buffer.from(slug, 'utf8'));
    d.setAuthTag(tag);
    text = Buffer.concat([d.update(body), d.final()]).toString('utf8');
  } catch {
    return { ok: false, reason: 'decrypt' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'claims' };
  }
  const claims = parseLinkClaims(parsed);
  if (!claims) return { ok: false, reason: 'claims' };
  if (claims.iat < nowS - LINK_MAX_AGE_S) return { ok: false, reason: 'expired' };
  if (claims.iat > nowS + LINK_MAX_FUTURE_S) return { ok: false, reason: 'future' };
  return { ok: true, claims };
}

/** 토큰 만들기 — 시험·규격 문서 예제와 같은 일(그룹웨어 쪽이 하는 일) */
export function sealLinkToken(claims: Record<string, unknown>, key: Buffer, slug: string, iv: Buffer = randomBytes(12)): string {
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(slug, 'utf8'));
  const enc = Buffer.concat([c.update(Buffer.from(JSON.stringify(claims), 'utf8')), c.final()]);
  return Buffer.concat([Buffer.from([LINK_TOKEN_VERSION]), iv, enc, c.getAuthTag()]).toString('base64url');
}

/** 쓴 토큰의 열쇠 — 기관 id와 jti의 sha256(원문은 남기지 않는다) */
export function jtiKey(organizationId: string, jti: string): string {
  return createHash('sha256').update(`${organizationId.toLowerCase()}:${jti}`).digest('hex');
}

/** 새 키 — 32바이트 base64url(43자). 관리자 화면에 한 번만 보인다 */
export function newLinkKey(): string {
  return randomBytes(LINK_KEY_BYTES).toString('base64url');
}

/** 저장해 둔 키 글 → 바이트. 꼴이 틀리면 null */
export function readLinkKey(text: string | null | undefined): Buffer | null {
  if (typeof text !== 'string' || !B64URL.test(text)) return null;
  const buf = Buffer.from(text, 'base64url');
  return buf.length === LINK_KEY_BYTES ? buf : null;
}

/** 그룹웨어 부서 이름 → WORKON 부서(짝 표에서 처음 맞는 것, 대소문자·앞뒤 공백 무시). 없으면 null */
export function linkDepartment(dept: string | null | undefined, mappings: SsoGroupMapping[] | null | undefined): SsoGroupMapping | null {
  const v = cleanGroupValue(dept ?? '');
  if (!v) return null;
  return groupDepartment({ dept: v }, 'dept', mappings);
}

/** 허용 도메인 안의 이메일인가 — 목록이 비면 거짓(자동 등록은 도메인을 정해야만 켠다) */
export function emailDomainAllowed(email: string, domains: string[] | null | undefined): boolean {
  if (!Array.isArray(domains) || domains.length === 0) return false;
  const at = email.lastIndexOf('@');
  if (at < 1) return false;
  const domain = email.slice(at + 1).toLowerCase();
  return domains.some((d) => typeof d === 'string' && d.trim().toLowerCase() === domain);
}

// ── 관리자 설정 입력(0141) ───────────────────────────────────────────────

export const LINK_MAX_DOMAINS = 10;
export const LINK_MAX_DEPT_MAPPINGS = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export type LinkSettingsInput = {
  enabled: boolean;
  emailDomains: string[];
  deptMappings: { value: string; departmentId: string }[];
  /** 처음 온 직원 자동 등록의 대기 부서 — null이면 자동 등록 끔 */
  provisionDepartmentId: string | null;
};

/** 관리자 화면이 보낸 링크·자동 등록 설정 검사 */
export function parseLinkSettings(raw: Record<string, unknown>): { ok: true; value: LinkSettingsInput } | { ok: false; message: string } {
  if (typeof raw.enabled !== 'boolean') return { ok: false, message: '켜짐 여부를 참·거짓으로 보내 주세요.' };
  const domainsRaw = raw.emailDomains ?? [];
  if (!Array.isArray(domainsRaw)) return { ok: false, message: '허용 이메일 도메인은 목록으로 보내 주세요.' };
  const emailDomains = [...new Set(domainsRaw.map((d) => (typeof d === 'string' ? d.trim().toLowerCase().replace(/^@/, '') : '')).filter(Boolean))];
  if (emailDomains.length > LINK_MAX_DOMAINS) return { ok: false, message: `허용 이메일 도메인은 ${LINK_MAX_DOMAINS}개까지입니다.` };
  const bad = emailDomains.find((d) => !DOMAIN.test(d));
  if (bad) return { ok: false, message: `'${bad.slice(0, 60)}'은(는) 도메인 꼴이 아닙니다(예: kfia.or.kr).` };
  const mapsRaw = raw.deptMappings ?? [];
  if (!Array.isArray(mapsRaw)) return { ok: false, message: '부서 짝 표는 목록으로 보내 주세요.' };
  if (mapsRaw.length > LINK_MAX_DEPT_MAPPINGS) return { ok: false, message: `부서 짝 표는 ${LINK_MAX_DEPT_MAPPINGS}줄까지입니다.` };
  const deptMappings: { value: string; departmentId: string }[] = [];
  const seen = new Set<string>();
  for (const m of mapsRaw) {
    const r = m && typeof m === 'object' ? (m as Record<string, unknown>) : {};
    const value = cleanGroupValue(r.value);
    const departmentId = typeof r.departmentId === 'string' ? r.departmentId.toLowerCase() : '';
    if (!value || value.length > 100) return { ok: false, message: '그룹웨어 부서 이름은 1~100자로 적어 주세요.' };
    if (!UUID.test(departmentId)) return { ok: false, message: 'WORKON 부서를 골라 주세요.' };
    if (seen.has(value.toLowerCase())) return { ok: false, message: `그룹웨어 부서 '${value.slice(0, 40)}'이(가) 두 번 있습니다.` };
    seen.add(value.toLowerCase());
    deptMappings.push({ value, departmentId });
  }
  const p = raw.provisionDepartmentId;
  if (p !== null && p !== undefined && (typeof p !== 'string' || !UUID.test(p))) return { ok: false, message: '대기 부서를 골라 주세요(비우면 자동 등록을 끕니다).' };
  return { ok: true, value: { enabled: raw.enabled, emailDomains, deptMappings, provisionDepartmentId: typeof p === 'string' ? p.toLowerCase() : null } };
}
