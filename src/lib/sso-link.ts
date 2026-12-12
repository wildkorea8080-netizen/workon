// src/lib/sso-link.ts
// 그룹웨어 링크 로그인 · 처음 온 직원 자동 등록(2026-12-11, 0141). 설계 docs/superpowers/specs/2026-12-11-groupware-link-login-design.md
//
// 흐름:
//   그룹웨어 → GET /api/sso/{slug}/link?t=… → finishLinkLogin
//     → 토큰 풀기(sso-link-spec) → 한 번만(jti) → 직원 찾기(sub → 이메일, 둘이 맞아야)
//       ├ 있음·동의함 → 부서 맞추기 → 12시간 세션
//       └ 동의 전(있는 직원) 또는 없음(자동 등록) → 대기 쿠키(10분) → /sso/consent
//   /sso/consent → POST /api/sso/consent → finishConsent → 조건 다시 확인 → 만들기·동의 기록 → 세션
//   OIDC(org-sso.ts finishSso)도 '직원 없음'이면 대기 쿠키(source 'oidc')로 같은 동의·만들기를 탄다.
//
// 지키는 것:
// - 링크로는 일반 직원만(관리자면 link_admin). 소속은 짝 표 → 대기 부서만 — 짐작하지 않는다(CLAUDE.md 구조적 위험 0).
// - 동의 전에는 아무것도 저장하지 않는다(쓴 jti 기록만). 동의 때 상한·이메일·부서를 다시 본다.
// - 자동 등록은 대기 부서와 허용 도메인이 모두 있을 때만.
// - 기록에 토큰·사번·이메일 원문을 남기지 않는다(접속 기록의 이메일은 기존 recordSignIn 규칙대로 사람으로만 남는다).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { canSignIn } from '@/lib/user-withdrawal';
import { decideSignIn } from '@/lib/sign-in-user';
import { isStoppedOrgStatus } from '@/lib/org-status';
import type { SignInOutcome } from '@/lib/sign-in-record';
import type { SeatCheck } from '@/lib/user-seats';
import { readGroupMappings, type SsoErrorCode } from '@/lib/org-sso-spec';
import {
  emailDomainAllowed, jtiKey, LINK_CONSENT_VERSION, LINK_ISSUER, LINK_MAX_AGE_S, LINK_MAX_FUTURE_S, LINK_SESSION_MAX_AGE_S,
  linkDepartment, openLinkToken, readLinkKey, SSO_PENDING_TTL_MS, type LinkClaims,
} from '@/lib/sso-link-spec';

/** OIDC 세션 길이 — org-sso.ts의 SSO_SESSION_MAX_AGE_S와 같다(순환 import를 피해 여기 적는다) */
export const OIDC_SESSION_MAX_AGE_S = 30 * 24 * 60 * 60;
export const SSO_CONSENT_PATH = '/sso/consent';

export type LinkConfigRow = { organization_id: string; enabled: boolean; key_encrypted: string | null; email_domains: string[] | null; dept_mappings: unknown };
export type LinkUserRow = {
  id: string; email: string | null; full_name: string | null; role: string | null; department_id: string | null;
  is_active: boolean | null; deleted_at: string | null; is_super_admin: boolean | null; sso_consent_version?: string | null;
};

/** 대기(동의 기다림) — 서명한 쿠키에 담는다 */
export type PendingSignup = {
  v: 1;
  source: 'link' | 'oidc';
  org: string; slug: string; issuer: string; sub: string;
  email: string; name: string;
  /** 그룹웨어가 준 부서 이름(화면 표시·다음 맞추기) */
  deptLabel: string | null;
  /** 들어갈 부서 — 새 사람: 짝 표 → 대기 부서, 있는 사람: 지금 부서 */
  departmentId: string;
  /** 동의만 받으면 되는 있는 직원 */
  existingUserId: string | null;
  /** (OIDC) 관리자 그룹(0115)에 든 값 — 만든 뒤 관리자로 올림 */
  adminGroup: string | null;
  /** (링크) 그룹웨어가 준 직위·전화 — 비어 있는 칸만 채운다(2026-12-12). 옛 쿠키엔 없음 */
  title?: string | null;
  phone?: string | null;
  exp: number;
};

export interface LinkIo {
  now(): number;
  loadOrgBySlug(slug: string): Promise<{ id: string; slug: string; status: string | null } | null>;
  loadLink(organizationId: string): Promise<LinkConfigRow | null>;
  /** (OIDC 자동 등록 다시 확인용) OIDC 허용 도메인 */
  oidcDomains(organizationId: string): Promise<string[] | null>;
  decrypt(text: string): string;
  /** organizations.sso_provision_department_id — NULL이면 자동 등록 꺼짐. 못 읽으면 던진다 */
  provisionDepartment(organizationId: string): Promise<string | null>;
  departmentInOrg(departmentId: string, organizationId: string): Promise<boolean>;
  /** 이 기관·발급자·sub에 묶인 직원(탈퇴한 사람도) — 없으면 null */
  findBySubject(organizationId: string, issuer: string, sub: string): Promise<LinkUserRow | null>;
  /** 이 직원에 묶인 sub(이 발급자) — 없으면 null */
  subjectOfUser(organizationId: string, issuer: string, userId: string): Promise<string | null>;
  /** 이 기관 부서의 직원(이메일, 대소문자 무시) — 없으면 null */
  findUser(email: string, organizationId: string): Promise<LinkUserRow | null>;
  /** 다른 기관에 가입된(탈퇴 안 한) 이메일인가 */
  emailElsewhere(email: string, organizationId: string): Promise<boolean>;
  /** 쓴 토큰 차지 — 처음이면 참, 이미 썼으면 거짓 */
  claimJti(keyHash: string, organizationId: string, expiresAt: string): Promise<boolean>;
  checkSeats(departmentId: string): Promise<SeatCheck>;
  createUser(a: { email: string; name: string; departmentId: string; consentVersion: string; jobTitle?: string | null; phone?: string | null }): Promise<{ id: string } | 'taken'>;
  /** 직위·전화가 비어 있으면 채운다 — 직원이 '내 정보'에 적은 값은 덮지 않는다(2026-12-12). 못 쓰면 던진다 */
  fillProfile?(a: { userId: string; jobTitle: string | null; phone: string | null }): Promise<void>;
  bindSubject(a: { organizationId: string; issuer: string; subject: string; userId: string }): Promise<void>;
  unbindSubject(a: { organizationId: string; issuer: string; subject: string }): Promise<void>;
  setConsent(userId: string, version: string): Promise<void>;
  syncDepartment(a: { userId: string; organizationId: string; from: string; to: string; group: string }): Promise<boolean>;
  syncRole?(a: { userId: string; organizationId: string; departmentId: string; to: 'ADMIN' | 'USER'; group: string | null }): Promise<boolean>;
  lockIfDormant(userId: string): Promise<boolean>;
  record(outcome: SignInOutcome, email: string | null, user: { id: string; departmentId: string | null } | null): Promise<void>;
  logProvisioned(a: { userId: string; departmentId: string; organizationId: string; source: 'link' | 'oidc'; mapped: boolean }): Promise<void>;
  report(step: string, detail: string, organizationId?: string): Promise<void>;
  mintSession(user: { id: string; email: string; name: string | null; role: 'ADMIN' | 'USER'; departmentId: string; maxAgeS: number }): Promise<string>;
}

export type FlowResult = { redirect: string; session?: string; maxAgeS?: number; pending?: string };

class LinkFail extends Error {
  constructor(public code: SsoErrorCode, public detail: string) { super(code); }
}

const failTo = (slug: string | null, code: SsoErrorCode) => `${slug ? `/signin/${encodeURIComponent(slug)}` : '/login'}?error=${code}`;

// ── 대기 쿠키(서명) ──────────────────────────────────────────────────────

function mac(body: string, secret: string): string {
  return createHmac('sha256', secret).update(`sso-pending.${body}`).digest('base64url');
}

export function sealPending(p: PendingSignup, secret: string): string {
  const body = Buffer.from(JSON.stringify(p), 'utf8').toString('base64url');
  return `${body}.${mac(body, secret)}`;
}

export function openPending(raw: string | null | undefined, secret: string, nowMs: number): PendingSignup | null {
  if (!raw || raw.length > 4000) return null;
  const [body, sig, extra] = raw.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const expect = Buffer.from(mac(body, secret));
  const got = Buffer.from(sig);
  if (expect.length !== got.length || !timingSafeEqual(expect, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as PendingSignup;
    if (p?.v !== 1 || typeof p.exp !== 'number' || p.exp < nowMs) return null;
    if (p.source !== 'link' && p.source !== 'oidc') return null;
    for (const k of ['org', 'slug', 'issuer', 'sub', 'email', 'name', 'departmentId'] as const) if (typeof p[k] !== 'string' || !p[k]) return null;
    return p;
  } catch {
    return null;
  }
}

// ── 공통 조각 ────────────────────────────────────────────────────────────

/** 들일 수 있는 직원인가 — 막히면 까닭. 링크는 관리자를 받지 않는다 */
async function admissible(user: LinkUserRow, source: 'link' | 'oidc', io: LinkIo): Promise<{ ok: true; role: 'ADMIN' | 'USER'; departmentId: string; name: string | null } | { ok: false; code: SsoErrorCode; outcome: SignInOutcome }> {
  if (user.is_super_admin) return { ok: false, code: 'sso_no_account', outcome: 'login_rejected' };
  if (!canSignIn(user)) return { ok: false, code: 'sso_rejected', outcome: 'login_rejected' };
  const decision = decideSignIn(user, false);
  if (!decision.ok) return { ok: false, code: 'sso_no_account', outcome: 'login_rejected' };
  if (source === 'link' && decision.role === 'ADMIN') return { ok: false, code: 'link_admin', outcome: 'login_rejected' };
  if (await io.lockIfDormant(user.id)) return { ok: false, code: 'sso_dormant', outcome: 'login_rejected' };
  return { ok: true, role: decision.role, departmentId: decision.departmentId, name: decision.name };
}

/** 일반 직원의 부서를 그룹웨어 부서(짝 표)에 맞춘다 — 짝이 없으면 그대로, 실패해도 들인다 */
async function syncLinkDepartment(user: { id: string; role: 'ADMIN' | 'USER'; departmentId: string }, dept: string | null, mappingsRaw: unknown, orgId: string, io: LinkIo): Promise<string> {
  if (user.role !== 'USER') return user.departmentId;
  const mapped = linkDepartment(dept, readGroupMappings(mappingsRaw));
  if (!mapped || mapped.departmentId === user.departmentId.toLowerCase()) return user.departmentId;
  try {
    if (await io.syncDepartment({ userId: user.id, organizationId: orgId, from: user.departmentId, to: mapped.departmentId, group: mapped.value })) return mapped.departmentId;
  } catch {
    await io.report('dept_sync', 'failed', orgId);
  }
  return user.departmentId;
}

/** 그룹웨어가 준 직위·전화로 빈 칸 채우기 — 실패해도 로그인은 그대로(기록만) */
async function fillProfileQuietly(io: LinkIo, userId: string, jobTitle: string | null | undefined, phone: string | null | undefined, organizationId: string): Promise<void> {
  if (!io.fillProfile || (!jobTitle && !phone)) return;
  try {
    await io.fillProfile({ userId, jobTitle: jobTitle ?? null, phone: phone ?? null });
  } catch {
    await io.report('profile', 'write_failed', organizationId);
  }
}

async function bindQuietly(io: LinkIo, a: { organizationId: string; issuer: string; subject: string; userId: string }): Promise<void> {
  try {
    await io.bindSubject(a);
  } catch {
    await io.report('subject', 'write_failed', a.organizationId);
  }
}

/** 새 사람이 들어갈 부서 — 짝 표의 이 기관 부서, 없으면 대기 부서. 자동 등록이 꺼졌으면 null */
async function provisionTarget(orgId: string, mapped: { departmentId: string } | null, io: LinkIo): Promise<{ departmentId: string; mapped: boolean } | null> {
  const waiting = await io.provisionDepartment(orgId);
  if (!waiting) return null;
  if (mapped && (await io.departmentInOrg(mapped.departmentId, orgId))) return { departmentId: mapped.departmentId, mapped: true };
  return { departmentId: waiting, mapped: false };
}

/** 새 사람을 만들어도 되는가(이메일·상한) — 막히면 까닭 */
async function creatable(email: string, departmentId: string, orgId: string, io: LinkIo): Promise<SsoErrorCode | null> {
  if (await io.emailElsewhere(email, orgId)) return 'sso_email_taken';
  const seats = await io.checkSeats(departmentId);
  if (!seats.ok) return seats.status === 403 ? 'sso_seat_limit' : 'sso_unavailable';
  return null;
}

// ── ① 링크 ───────────────────────────────────────────────────────────────

export async function finishLinkLogin(slug: string, token: string | null, io: LinkIo, secret: string): Promise<FlowResult> {
  let orgId: string | undefined;
  try {
    const org = await io.loadOrgBySlug(slug);
    if (!org || isStoppedOrgStatus(org.status)) throw new LinkFail('link_disabled', 'org');
    orgId = org.id;
    const link = await io.loadLink(org.id);
    if (!link?.enabled || !link.key_encrypted) throw new LinkFail('link_disabled', 'disabled');
    let key: Buffer | null = null;
    try {
      key = readLinkKey(io.decrypt(link.key_encrypted));
    } catch {
      key = null;
    }
    if (!key) throw new LinkFail('link_invalid', 'key');

    const nowS = Math.floor(io.now() / 1000);
    const opened = openLinkToken(token ?? '', key, org.slug, nowS);
    if (!opened.ok) throw new LinkFail(opened.reason === 'expired' || opened.reason === 'future' ? 'link_expired' : 'link_invalid', `token_${opened.reason}`);
    const c: LinkClaims = opened.claims;
    // 한 번만 — 유효 시간이 끝나는 때까지 적어 둔다(그 뒤엔 시간으로 어차피 거절)
    const expiresAt = new Date((c.iat + LINK_MAX_AGE_S + LINK_MAX_FUTURE_S) * 1000).toISOString();
    if (!(await io.claimJti(jtiKey(org.id, c.jti), org.id, expiresAt))) throw new LinkFail('link_used', 'jti');

    // 직원 찾기 — sub와 이메일이 같은 사람을 가리켜야 한다
    let user: LinkUserRow | null = await io.findBySubject(org.id, LINK_ISSUER, c.sub);
    if (user?.deleted_at) {
      // 탈퇴한 직원의 사번이 다시 왔다 — 묶음을 지우고 새 사람으로 본다(사번 재사용)
      await io.unbindSubject({ organizationId: org.id, issuer: LINK_ISSUER, subject: c.sub });
      user = null;
    }
    if (user && (user.email ?? '').toLowerCase() !== c.email) throw new LinkFail('link_mismatch', 'sub_email');
    if (!user) {
      user = await io.findUser(c.email, org.id);
      if (user) {
        const bound = await io.subjectOfUser(org.id, LINK_ISSUER, user.id);
        if (bound && bound !== c.sub) throw new LinkFail('link_mismatch', 'email_sub');
      }
    }

    if (user) {
      const ok = await admissible(user, 'link', io);
      if (!ok.ok) {
        await io.record(ok.outcome, c.email, { id: user.id, departmentId: user.department_id });
        return { redirect: failTo(org.slug, ok.code) };
      }
      if (user.sso_consent_version !== LINK_CONSENT_VERSION) {
        const pending: PendingSignup = {
          v: 1, source: 'link', org: org.id, slug: org.slug, issuer: LINK_ISSUER, sub: c.sub, email: c.email, name: c.name,
          deptLabel: c.dept, departmentId: ok.departmentId, existingUserId: user.id, adminGroup: null, title: c.title, phone: c.phone, exp: io.now() + SSO_PENDING_TTL_MS,
        };
        return { redirect: SSO_CONSENT_PATH, pending: sealPending(pending, secret) };
      }
      const departmentId = await syncLinkDepartment({ id: user.id, role: ok.role, departmentId: ok.departmentId }, c.dept, link.dept_mappings, org.id, io);
      await bindQuietly(io, { organizationId: org.id, issuer: LINK_ISSUER, subject: c.sub, userId: user.id });
      await fillProfileQuietly(io, user.id, c.title, c.phone, org.id);
      await io.record('login', c.email, { id: user.id, departmentId });
      const session = await io.mintSession({ id: user.id, email: user.email ?? c.email, name: ok.name, role: ok.role, departmentId, maxAgeS: LINK_SESSION_MAX_AGE_S });
      return { redirect: '/', session, maxAgeS: LINK_SESSION_MAX_AGE_S };
    }

    // 처음 온 사람 — 자동 등록
    const target = await provisionTarget(org.id, linkDepartment(c.dept, readGroupMappings(link.dept_mappings)), io);
    if (!target) {
      await io.record('login_rejected', c.email, null);
      return { redirect: failTo(org.slug, 'sso_no_account') };
    }
    if (!emailDomainAllowed(c.email, link.email_domains)) {
      await io.record('login_rejected', c.email, null);
      return { redirect: failTo(org.slug, 'sso_domain') };
    }
    const blocked = await creatable(c.email, target.departmentId, org.id, io);
    if (blocked) {
      await io.record('login_rejected', c.email, null);
      return { redirect: failTo(org.slug, blocked) };
    }
    const pending: PendingSignup = {
      v: 1, source: 'link', org: org.id, slug: org.slug, issuer: LINK_ISSUER, sub: c.sub, email: c.email, name: c.name,
      deptLabel: c.dept, departmentId: target.departmentId, existingUserId: null, adminGroup: null, title: c.title, phone: c.phone, exp: io.now() + SSO_PENDING_TTL_MS,
    };
    return { redirect: SSO_CONSENT_PATH, pending: sealPending(pending, secret) };
  } catch (error) {
    if (error instanceof LinkFail) {
      await io.report('link', error.detail, orgId);
      return { redirect: failTo(slug, error.code) };
    }
    await io.report('link', error instanceof Error ? error.name : 'unknown', orgId);
    return { redirect: failTo(slug, 'sso_unavailable') };
  }
}

// ── ② 동의 ───────────────────────────────────────────────────────────────

/** 동의 화면이 보일 내용 — 대기 쿠키가 없거나 지났으면 null */
export function consentView(raw: string | null | undefined, secret: string, nowMs: number): { name: string; email: string; deptLabel: string | null; slug: string; existing: boolean } | null {
  const p = openPending(raw, secret, nowMs);
  return p ? { name: p.name, email: p.email, deptLabel: p.deptLabel, slug: p.slug, existing: !!p.existingUserId } : null;
}

export async function finishConsent(raw: string | null | undefined, accept: boolean, io: LinkIo, secret: string): Promise<FlowResult> {
  const p = openPending(raw, secret, io.now());
  if (!p) return { redirect: failTo(null, 'sso_expired') };
  if (!accept) return { redirect: failTo(p.slug, 'sso_consent_declined') };
  const maxAgeS = p.source === 'link' ? LINK_SESSION_MAX_AGE_S : OIDC_SESSION_MAX_AGE_S;
  try {
    const org = await io.loadOrgBySlug(p.slug);
    if (!org || org.id !== p.org || isStoppedOrgStatus(org.status)) throw new LinkFail('sso_unavailable', 'org');
    const link = p.source === 'link' ? await io.loadLink(org.id) : null;
    if (p.source === 'link' && !link?.enabled) throw new LinkFail('link_disabled', 'disabled');

    // 있는 직원 — 동의만 기록하고 들인다(그 사이 바뀐 것은 다시 본다)
    let existing: LinkUserRow | null = null;
    if (p.existingUserId) {
      existing = await io.findUser(p.email, org.id);
      if (!existing || existing.id !== p.existingUserId) throw new LinkFail('link_mismatch', 'consent_user_changed');
    } else {
      // 그 사이 같은 이메일이 이 기관에 생겼으면 그 사람으로 본다(두 번 만들지 않게)
      existing = await io.findUser(p.email, org.id);
      if (existing) {
        const bound = await io.subjectOfUser(org.id, p.issuer, existing.id);
        if (bound && bound !== p.sub) throw new LinkFail('link_mismatch', 'consent_email_sub');
      }
    }

    if (existing) {
      const ok = await admissible(existing, p.source, io);
      if (!ok.ok) {
        await io.record(ok.outcome, p.email, { id: existing.id, departmentId: existing.department_id });
        return { redirect: failTo(p.slug, ok.code) };
      }
      await io.setConsent(existing.id, LINK_CONSENT_VERSION);
      const departmentId = p.source === 'link'
        ? await syncLinkDepartment({ id: existing.id, role: ok.role, departmentId: ok.departmentId }, p.deptLabel, link?.dept_mappings, org.id, io)
        : ok.departmentId;
      await bindQuietly(io, { organizationId: org.id, issuer: p.issuer, subject: p.sub, userId: existing.id });
      if (p.source === 'link') await fillProfileQuietly(io, existing.id, p.title, p.phone, org.id);
      await io.record('login', p.email, { id: existing.id, departmentId });
      const session = await io.mintSession({ id: existing.id, email: existing.email ?? p.email, name: ok.name, role: ok.role, departmentId, maxAgeS });
      return { redirect: '/', session, maxAgeS };
    }

    // 새 사람 — 자동 등록 조건을 모두 다시 본다(동의 화면에 머무는 사이 바뀌었을 수 있다)
    const waiting = await io.provisionDepartment(org.id);
    if (!waiting) throw new LinkFail('sso_no_account', 'provision_off');
    const domains = p.source === 'link' ? link?.email_domains ?? [] : (await io.oidcDomains(org.id)) ?? [];
    if (!emailDomainAllowed(p.email, domains)) throw new LinkFail('sso_domain', 'domain');
    const departmentId = (await io.departmentInOrg(p.departmentId, org.id)) ? p.departmentId : waiting;
    const blocked = await creatable(p.email, departmentId, org.id, io);
    if (blocked) throw new LinkFail(blocked, 'creatable');
    const created = await io.createUser({ email: p.email, name: p.name, departmentId, consentVersion: LINK_CONSENT_VERSION, jobTitle: p.title ?? null, phone: p.phone ?? null });
    if (created === 'taken') throw new LinkFail('sso_email_taken', 'taken');
    await io.logProvisioned({ userId: created.id, departmentId, organizationId: org.id, source: p.source, mapped: departmentId !== waiting });
    await bindQuietly(io, { organizationId: org.id, issuer: p.issuer, subject: p.sub, userId: created.id });
    // (OIDC) 관리자 그룹(0115) — 만든 직후 같은 로그인에서. 못 올리면 일반 직원으로 들인다
    let role: 'ADMIN' | 'USER' = 'USER';
    if (p.source === 'oidc' && p.adminGroup && io.syncRole) {
      try {
        if (await io.syncRole({ userId: created.id, organizationId: org.id, departmentId, to: 'ADMIN', group: p.adminGroup })) role = 'ADMIN';
      } catch {
        await io.report('role_sync', 'failed', org.id);
      }
    }
    await io.record('login', p.email, { id: created.id, departmentId });
    const session = await io.mintSession({ id: created.id, email: p.email, name: p.name, role, departmentId, maxAgeS });
    return { redirect: '/', session, maxAgeS };
  } catch (error) {
    if (error instanceof LinkFail) {
      await io.report('consent', error.detail, p.org);
      if (error.code !== 'sso_unavailable') await io.record('login_rejected', p.email, null);
      return { redirect: failTo(p.slug, error.code) };
    }
    await io.report('consent', error instanceof Error ? error.name : 'unknown', p.org);
    return { redirect: failTo(p.slug, 'sso_unavailable') };
  }
}

/** (OIDC) 직원이 없을 때 — 자동 등록이 켜져 있고 OIDC 허용 도메인 안이면 대기 쿠키. 아니면 null(지금처럼 sso_no_account) */
export async function oidcProvisionPending(
  a: { org: { id: string; slug: string }; issuer: string; sub: string | null; email: string; name: string | null; domains: string[]; mapped: { departmentId: string } | null; adminGroup: string | null },
  io: LinkIo,
  secret: string,
): Promise<{ redirect: string; pending?: string } | null> {
  if (!a.sub || a.sub.length > 255) return null;
  if (!emailDomainAllowed(a.email, a.domains)) return null;
  const target = await provisionTarget(a.org.id, a.mapped, io);
  if (!target) return null;
  const blocked = await creatable(a.email, target.departmentId, a.org.id, io);
  if (blocked) return { redirect: failTo(a.org.slug, blocked) };
  const name = (a.name ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 50) || a.email.split('@')[0];
  const pending: PendingSignup = {
    v: 1, source: 'oidc', org: a.org.id, slug: a.org.slug, issuer: a.issuer, sub: a.sub, email: a.email, name,
    deptLabel: null, departmentId: target.departmentId, existingUserId: null, adminGroup: a.adminGroup, exp: io.now() + SSO_PENDING_TTL_MS,
  };
  return { redirect: SSO_CONSENT_PATH, pending: sealPending(pending, secret) };
}
