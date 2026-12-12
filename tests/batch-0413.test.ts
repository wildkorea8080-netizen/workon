// 그룹웨어 링크 로그인 · 처음 온 직원 자동 등록(2026-12-11, 0141)
// 설계 docs/superpowers/specs/2026-12-11-groupware-link-login-design.md
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  emailDomainAllowed, LINK_CONSENT_VERSION, LINK_ISSUER, LINK_SESSION_MAX_AGE_S, linkDepartment, openLinkToken, parseLinkClaims,
  parseLinkSettings, readLinkKey, sealLinkToken,
} from '@/lib/sso-link-spec';
import { finishConsent, finishLinkLogin, openPending, OIDC_SESSION_MAX_AGE_S, oidcProvisionPending, type LinkIo, type LinkUserRow } from '@/lib/sso-link';
import { ssoErrorMessage } from '@/lib/org-sso-spec';

const KEY = randomBytes(32);
const KEY_TEXT = KEY.toString('base64url');
const SLUG = 'kfia';
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const WAITING = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GENERAL = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_DEPT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SECRET = 'test-secret';
const NOW = 1_765_430_000_000;
const NOW_S = Math.floor(NOW / 1000);

let jtiSeq = 0;
function claims(over: Record<string, unknown> = {}) {
  jtiSeq += 1;
  return { sub: 'E1001', email: 'hong@kfia.or.kr', name: '홍길동', dept: '총무팀', iat: NOW_S, jti: `jti-${String(jtiSeq).padStart(16, '0')}`, ...over };
}
const tokenOf = (c: Record<string, unknown>, slug = SLUG, key = KEY) => sealLinkToken(c, key, slug);

type World = {
  users: (LinkUserRow & { org: string })[];
  subjects: { org: string; issuer: string; sub: string; userId: string }[];
  usedJti: Set<string>;
  waiting: string | null;
  linkEnabled: boolean;
  domains: string[];
  mappings: { value: string; departmentId: string }[];
  seatsOk: boolean;
  elsewhere: Set<string>;
  orgStatus: string;
  events: string[];
  created: { email: string; departmentId: string; jobTitle?: string | null; phone?: string | null }[];
  profiles: { userId: string; jobTitle: string | null; phone: string | null }[];
  profileFails?: boolean;
  consents: string[];
  moves: { to: string }[];
};

function world(over: Partial<World> = {}): World {
  return {
    users: [], subjects: [], usedJti: new Set(), waiting: WAITING, linkEnabled: true, domains: ['kfia.or.kr'],
    mappings: [{ value: '총무팀', departmentId: GENERAL }], seatsOk: true, elsewhere: new Set(), orgStatus: 'active',
    events: [], created: [], consents: [], moves: [], profiles: [], ...over,
  };
}

function ioOf(w: World): LinkIo {
  const deptOrg: Record<string, string> = { [WAITING]: ORG, [GENERAL]: ORG, [ADMIN_DEPT]: ORG };
  return {
    now: () => NOW,
    async loadOrgBySlug(slug) { return slug === SLUG ? { id: ORG, slug: SLUG, status: w.orgStatus } : null; },
    async loadLink() { return { organization_id: ORG, enabled: w.linkEnabled, key_encrypted: `enc:${KEY_TEXT}`, email_domains: w.domains, dept_mappings: w.mappings }; },
    async oidcDomains() { return w.domains; },
    decrypt: (t) => t.replace(/^enc:/, ''),
    async provisionDepartment() { return w.waiting; },
    async departmentInOrg(d, o) { return deptOrg[d] === o; },
    async findBySubject(o, iss, sub) {
      const s = w.subjects.find((x) => x.org === o && x.issuer === iss && x.sub === sub);
      return s ? w.users.find((u) => u.id === s.userId) ?? null : null;
    },
    async subjectOfUser(o, iss, userId) { return w.subjects.find((x) => x.org === o && x.issuer === iss && x.userId === userId)?.sub ?? null; },
    async findUser(email, o) { return w.users.find((u) => u.org === o && (u.email ?? '').toLowerCase() === email && !u.deleted_at) ?? null; },
    async emailElsewhere(email) { return w.elsewhere.has(email); },
    async claimJti(k) { if (w.usedJti.has(k)) return false; w.usedJti.add(k); return true; },
    async checkSeats() { return w.seatsOk ? { ok: true, used: 1, limit: 10, remaining: 9 } : { ok: false, status: 403, code: 'SEAT_LIMIT', message: 'x' }; },
    async createUser({ email, name, departmentId, jobTitle, phone }) {
      const id = `u-${w.users.length + 1}`;
      w.users.push({ id, email, full_name: name, role: 'USER', department_id: departmentId, is_active: true, deleted_at: null, is_super_admin: false, sso_consent_version: LINK_CONSENT_VERSION, org: ORG });
      w.created.push({ email, departmentId, ...(jobTitle || phone ? { jobTitle, phone } : {}) });
      return { id };
    },
    async fillProfile(a) { if (w.profileFails) throw new Error('db'); w.profiles.push(a); },
    async bindSubject({ organizationId, issuer, subject, userId }) {
      w.subjects = w.subjects.filter((s) => !(s.org === organizationId && s.issuer === issuer && s.sub === subject));
      w.subjects.push({ org: organizationId, issuer, sub: subject, userId });
    },
    async unbindSubject({ organizationId, issuer, subject }) { w.subjects = w.subjects.filter((s) => !(s.org === organizationId && s.issuer === issuer && s.sub === subject)); },
    async setConsent(userId, v) { w.consents.push(userId); const u = w.users.find((x) => x.id === userId); if (u) u.sso_consent_version = v; },
    async syncDepartment({ userId, to }) { const u = w.users.find((x) => x.id === userId); if (u) u.department_id = to; w.moves.push({ to }); return true; },
    async syncRole({ userId }) { const u = w.users.find((x) => x.id === userId); if (u) u.role = 'ADMIN'; return true; },
    async lockIfDormant() { return false; },
    async record(outcome) { w.events.push(`record:${outcome}`); },
    async logProvisioned() { w.events.push('provisioned'); },
    async report(step, detail) { w.events.push(`report:${step}:${detail}`); },
    async mintSession(u) { return `session:${u.id}:${u.role}:${u.departmentId}:${u.maxAgeS}`; },
  };
}

function addUser(w: World, over: Partial<LinkUserRow> = {}, sub?: string) {
  const u = { id: `u-${w.users.length + 1}`, email: 'hong@kfia.or.kr', full_name: '홍길동', role: 'USER', department_id: WAITING, is_active: true, deleted_at: null, is_super_admin: false, sso_consent_version: LINK_CONSENT_VERSION, org: ORG, ...over };
  w.users.push(u);
  if (sub) w.subjects.push({ org: ORG, issuer: LINK_ISSUER, sub, userId: u.id });
  return u;
}

describe('토큰 규칙', () => {
  it('맞는 토큰은 칸을 다듬어 연다', () => {
    const r = openLinkToken(tokenOf(claims({ email: ' Hong@KFIA.or.kr ', name: '  홍 길동 ' })), KEY, SLUG, NOW_S);
    expect(r.ok && r.claims.email).toBe('hong@kfia.or.kr');
    expect(r.ok && r.claims.name).toBe('홍 길동');
  });
  it('태그 변조·다른 기관 경로(AAD)·다른 키는 풀리지 않는다', () => {
    const t = tokenOf(claims());
    const buf = Buffer.from(t, 'base64url');
    buf[buf.length - 1] ^= 1;
    expect(openLinkToken(buf.toString('base64url'), KEY, SLUG, NOW_S)).toEqual({ ok: false, reason: 'decrypt' });
    expect(openLinkToken(t, KEY, 'other-org', NOW_S)).toEqual({ ok: false, reason: 'decrypt' });
    expect(openLinkToken(t, randomBytes(32), SLUG, NOW_S)).toEqual({ ok: false, reason: 'decrypt' });
  });
  it('판 번호·꼴', () => {
    const buf = Buffer.from(tokenOf(claims()), 'base64url');
    buf[0] = 2;
    expect(openLinkToken(buf.toString('base64url'), KEY, SLUG, NOW_S)).toEqual({ ok: false, reason: 'version' });
    expect(openLinkToken('짧음', KEY, SLUG, NOW_S).ok).toBe(false);
    expect(openLinkToken('a'.repeat(5000), KEY, SLUG, NOW_S)).toEqual({ ok: false, reason: 'format' });
  });
  it('180초 넘게 지났거나 60초 넘게 앞서면 거절', () => {
    expect(openLinkToken(tokenOf(claims({ iat: NOW_S - 180 })), KEY, SLUG, NOW_S).ok).toBe(true);
    expect(openLinkToken(tokenOf(claims({ iat: NOW_S - 181 })), KEY, SLUG, NOW_S)).toEqual({ ok: false, reason: 'expired' });
    expect(openLinkToken(tokenOf(claims({ iat: NOW_S + 61 })), KEY, SLUG, NOW_S)).toEqual({ ok: false, reason: 'future' });
  });
  it('칸 꼴이 틀리면 claims', () => {
    for (const bad of [{ name: 'x'.repeat(51) }, { email: 'not-email' }, { jti: 'short' }, { sub: '' }, { iat: 1.5 }, { dept: 5 }, { dept: 'x'.repeat(101) }]) {
      expect(parseLinkClaims(claims(bad))).toBeNull();
    }
    expect(parseLinkClaims(claims({ dept: null }))?.dept).toBeNull();
  });
  it('키 글·부서 짝·도메인', () => {
    expect(readLinkKey(KEY_TEXT)?.length).toBe(32);
    expect(readLinkKey('abc')).toBeNull();
    expect(linkDepartment(' 총무팀 ', [{ value: '총무팀', departmentId: GENERAL }])?.departmentId).toBe(GENERAL);
    expect(linkDepartment('기획팀', [{ value: '총무팀', departmentId: GENERAL }])).toBeNull();
    expect(linkDepartment(null, [{ value: '총무팀', departmentId: GENERAL }])).toBeNull();
    expect(emailDomainAllowed('a@kfia.or.kr', ['kfia.or.kr'])).toBe(true);
    expect(emailDomainAllowed('a@evil.kr', ['kfia.or.kr'])).toBe(false);
    expect(emailDomainAllowed('a@kfia.or.kr', [])).toBe(false);
  });
  it('관리자 설정 입력 검사', () => {
    expect(parseLinkSettings({ enabled: true, emailDomains: ['@KFIA.or.kr'], deptMappings: [], provisionDepartmentId: null })).toEqual({ ok: true, value: { enabled: true, emailDomains: ['kfia.or.kr'], deptMappings: [], provisionDepartmentId: null } });
    expect(parseLinkSettings({ enabled: 'y' }).ok).toBe(false);
    expect(parseLinkSettings({ enabled: true, emailDomains: ['kfia'] }).ok).toBe(false);
    expect(parseLinkSettings({ enabled: true, deptMappings: [{ value: 'a', departmentId: GENERAL }, { value: 'A', departmentId: WAITING }] }).ok).toBe(false);
    expect(parseLinkSettings({ enabled: true, provisionDepartmentId: 'x' }).ok).toBe(false);
  });
  it('까닭 코드마다 안내 글이 있다', () => {
    for (const c of ['link_expired', 'link_used', 'link_invalid', 'link_disabled', 'link_mismatch', 'link_admin', 'sso_seat_limit', 'sso_email_taken', 'sso_consent_declined']) {
      expect(ssoErrorMessage(c)).toBeTruthy();
    }
  });
});

describe('링크 로그인', () => {
  it('동의한 직원은 12시간 세션, 짝 표대로 부서를 옮기고 sub를 묶는다', async () => {
    const w = world();
    const u = addUser(w);
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect(out.redirect).toBe('/');
    expect(out.session).toBe(`session:${u.id}:USER:${GENERAL}:${LINK_SESSION_MAX_AGE_S}`);
    expect(out.maxAgeS).toBe(LINK_SESSION_MAX_AGE_S);
    expect(w.subjects).toEqual([{ org: ORG, issuer: LINK_ISSUER, sub: 'E1001', userId: u.id }]);
  });
  it('짝이 없는 부서면 지금 부서 그대로(대기 부서로 되돌리지 않음)', async () => {
    const w = world();
    addUser(w, { department_id: GENERAL });
    const out = await finishLinkLogin(SLUG, tokenOf(claims({ dept: '없는팀' })), ioOf(w), SECRET);
    expect(out.session).toContain(`:USER:${GENERAL}:`);
    expect(w.moves).toEqual([]);
  });
  it('같은 링크 두 번 → link_used', async () => {
    const w = world();
    addUser(w);
    const t = tokenOf(claims());
    await finishLinkLogin(SLUG, t, ioOf(w), SECRET);
    expect((await finishLinkLogin(SLUG, t, ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=link_used');
  });
  it('지난 링크·틀린 토큰·꺼짐·정지 기관', async () => {
    expect((await finishLinkLogin(SLUG, tokenOf(claims({ iat: NOW_S - 600 })), ioOf(world()), SECRET)).redirect).toBe('/signin/kfia?error=link_expired');
    expect((await finishLinkLogin(SLUG, 'abc', ioOf(world()), SECRET)).redirect).toBe('/signin/kfia?error=link_invalid');
    expect((await finishLinkLogin(SLUG, null, ioOf(world()), SECRET)).redirect).toBe('/signin/kfia?error=link_invalid');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(world({ linkEnabled: false })), SECRET)).redirect).toBe('/signin/kfia?error=link_disabled');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(world({ orgStatus: 'suspended' })), SECRET)).redirect).toBe('/signin/kfia?error=link_disabled');
  });
  it('관리자는 링크로 들이지 않는다', async () => {
    const w = world();
    addUser(w, { role: 'ADMIN', department_id: ADMIN_DEPT });
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=link_admin');
  });
  it('사용 중지 계정은 막는다', async () => {
    const w = world();
    addUser(w, { is_active: false });
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=sso_rejected');
  });
  it('sub와 이메일이 다른 사람이면 거절(사번 재발급·탈취)', async () => {
    const w = world();
    addUser(w, { email: 'old@kfia.or.kr' }, 'E1001');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=link_mismatch');
    const w2 = world();
    addUser(w2, {}, 'E9999');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w2), SECRET)).redirect).toBe('/signin/kfia?error=link_mismatch');
  });
  it('탈퇴 직원에 묶인 사번은 풀고 새 사람으로 본다', async () => {
    const w = world();
    addUser(w, { email: 'withdrawn+x@deleted.invalid', deleted_at: '2026-01-01' }, 'E1001');
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect(out.redirect).toBe('/sso/consent');
    expect(w.subjects).toEqual([]);
  });
  it('동의 전인 있는 직원은 동의 화면으로(아직 아무것도 바꾸지 않음)', async () => {
    const w = world();
    const u = addUser(w, { sso_consent_version: null });
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect(out.redirect).toBe('/sso/consent');
    expect(out.session).toBeUndefined();
    const p = openPending(out.pending, SECRET, NOW)!;
    expect(p.existingUserId).toBe(u.id);
    expect(w.moves).toEqual([]);
    expect(w.subjects).toEqual([]);
    const done = await finishConsent(out.pending, true, ioOf(w), SECRET);
    expect(done.session).toBe(`session:${u.id}:USER:${GENERAL}:${LINK_SESSION_MAX_AGE_S}`);
    expect(w.consents).toEqual([u.id]);
  });
});

describe('처음 온 직원 자동 등록', () => {
  it('짝 표 부서로, 동의 전에는 만들지 않는다', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect(out.redirect).toBe('/sso/consent');
    expect(w.created).toEqual([]);
    const done = await finishConsent(out.pending, true, ioOf(w), SECRET);
    expect(w.created).toEqual([{ email: 'hong@kfia.or.kr', departmentId: GENERAL }]);
    expect(done.session).toContain(`:USER:${GENERAL}:${LINK_SESSION_MAX_AGE_S}`);
    expect(w.events).toContain('provisioned');
    expect(w.subjects[0]).toMatchObject({ issuer: LINK_ISSUER, sub: 'E1001' });
  });
  it('짝이 없으면 대기 부서', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims({ dept: '기획팀' })), ioOf(w), SECRET);
    await finishConsent(out.pending, true, ioOf(w), SECRET);
    expect(w.created[0].departmentId).toBe(WAITING);
  });
  it('짝 표의 부서가 다른 기관 것이면 대기 부서(짐작하지 않음)', async () => {
    const w = world({ mappings: [{ value: '총무팀', departmentId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }] });
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    await finishConsent(out.pending, true, ioOf(w), SECRET);
    expect(w.created[0].departmentId).toBe(WAITING);
  });
  it('대기 부서가 없으면(꺼짐) 만들지 않는다', async () => {
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(world({ waiting: null })), SECRET)).redirect).toBe('/signin/kfia?error=sso_no_account');
  });
  it('허용 도메인 밖·다른 기관 이메일·인원 상한', async () => {
    expect((await finishLinkLogin(SLUG, tokenOf(claims({ email: 'x@gmail.com' })), ioOf(world()), SECRET)).redirect).toBe('/signin/kfia?error=sso_domain');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(world({ domains: [] })), SECRET)).redirect).toBe('/signin/kfia?error=sso_domain');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(world({ elsewhere: new Set(['hong@kfia.or.kr']) })), SECRET)).redirect).toBe('/signin/kfia?error=sso_email_taken');
    expect((await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(world({ seatsOk: false })), SECRET)).redirect).toBe('/signin/kfia?error=sso_seat_limit');
  });
  it('동의 화면에 있는 사이 상한이 찼으면 동의해도 만들지 않는다', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    w.seatsOk = false;
    expect((await finishConsent(out.pending, true, ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=sso_seat_limit');
    expect(w.created).toEqual([]);
  });
  it('그 사이 자동 등록을 껐으면 만들지 않는다', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    w.waiting = null;
    expect((await finishConsent(out.pending, true, ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=sso_no_account');
    expect(w.created).toEqual([]);
  });
  it('동의하지 않으면 아무것도 저장하지 않는다', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect((await finishConsent(out.pending, false, ioOf(w), SECRET)).redirect).toBe('/signin/kfia?error=sso_consent_declined');
    expect(w.created).toEqual([]);
    expect(w.subjects).toEqual([]);
  });
  it('대기 쿠키 위조·만료', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect(openPending(out.pending, 'other-secret', NOW)).toBeNull();
    expect(openPending(out.pending, SECRET, NOW + 11 * 60_000)).toBeNull();
    const [body] = out.pending!.split('.');
    const forged = `${body}.${'A'.repeat(43)}`;
    expect((await finishConsent(forged, true, ioOf(w), SECRET)).redirect).toBe('/login?error=sso_expired');
  });
});

describe('기관 계정(OIDC) 자동 등록', () => {
  const base = { org: { id: ORG, slug: SLUG }, issuer: 'https://idp.example.kr', sub: 'oidc-1', email: 'kim@kfia.or.kr', name: '김철수', domains: ['kfia.or.kr'], mapped: null, adminGroup: null };
  it('대기 부서·도메인이 있으면 동의 뒤 만들고 30일 세션', async () => {
    const w = world();
    const p = await oidcProvisionPending(base, ioOf(w), SECRET);
    expect(p?.redirect).toBe('/sso/consent');
    const done = await finishConsent(p!.pending, true, ioOf(w), SECRET);
    expect(done.maxAgeS).toBe(OIDC_SESSION_MAX_AGE_S);
    expect(w.created).toEqual([{ email: 'kim@kfia.or.kr', departmentId: WAITING }]);
    expect(w.subjects[0]).toMatchObject({ issuer: 'https://idp.example.kr', sub: 'oidc-1' });
  });
  it('OIDC 허용 도메인이 비었거나 대기 부서가 없으면 자동 등록하지 않음(지금처럼 sso_no_account)', async () => {
    expect(await oidcProvisionPending({ ...base, domains: [] }, ioOf(world()), SECRET)).toBeNull();
    expect(await oidcProvisionPending(base, ioOf(world({ waiting: null })), SECRET)).toBeNull();
  });
  it('관리자 그룹이면 만든 직후 관리자로', async () => {
    const w = world();
    const p = await oidcProvisionPending({ ...base, adminGroup: 'workon-admins' }, ioOf(w), SECRET);
    const done = await finishConsent(p!.pending, true, ioOf(w), SECRET);
    expect(done.session).toContain(':ADMIN:');
  });
});

describe('연결된 자리', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('마이그레이션 0141이 칸·표를 만든다', () => {
    const sql = read('supabase/migrations/0141_sso_link_login.sql');
    for (const s of ['sso_provision_department_id', 'org_sso_links', 'sso_link_uses', 'sso_provisioned_at', 'sso_consent_version', 'ENABLE ROW LEVEL SECURITY']) expect(sql).toContain(s);
  });
  it('미들웨어가 동의 화면을 로그인 화면으로 본다', () => {
    expect(read('src/middleware.ts')).toMatch(/SIGN_IN_PAGES = .*\|sso\)/);
  });
  it('자동 등록 계정은 메일 비밀번호 찾기를 막는다', () => {
    const src = read('src/lib/password-reset-mail.ts');
    expect(src).toContain('!user.sso_provisioned_at');
    expect(src).toMatch(/USER_COLUMNS = '[^']*sso_provisioned_at/);
  });
  it('OIDC 돌아옴이 자동 등록 io를 넘기고 대기 쿠키를 심는다', () => {
    const route = read('src/app/api/sso/callback/route.ts');
    expect(route).toContain('defaultLinkIo(meta)');
    expect(route).toContain('applySsoCookies');
  });
  it('링크 라우트는 토큰을 기록하지 않고 Referer를 남기지 않는다', () => {
    const route = read('src/app/api/sso/[slug]/link/route.ts');
    expect(route).toContain("'Referrer-Policy', 'no-referrer'");
    expect(read('src/lib/sso-link-io.ts')).not.toMatch(/details:\s*\{[^}]*token/);
  });
});


describe('규격 문서의 Node 예제', () => {
  it('문서의 코드로 만든 토큰을 WORKON이 연다', () => {
    const doc = readFileSync('docs/GROUPWARE_LINK_LOGIN.md', 'utf8');
    const code = doc.split(/```js\r?\n/)[1].split('```')[0];
    const make = new Function('require', `${code}\nreturn makeWorkonToken;`)(createRequire(import.meta.url)) as (k: string, s: string, u: Record<string, string>) => string;
    const t = make(KEY_TEXT, SLUG, { sub: 'E1001', email: 'hong@kfia.or.kr', name: '홍길동', dept: '총무팀' });
    const r = openLinkToken(t, KEY, SLUG, Math.floor(Date.now() / 1000));
    expect(r.ok && r.claims.sub).toBe('E1001');
  });
});


describe('그룹웨어가 준 직위·전화(2026-12-12)', () => {
  it('선택 칸 — 다듬어 받고, 길면 버리고(로그인은 그대로), 글이 아니면 토큰 거절', () => {
    const c = parseLinkClaims(claims({ title: '  대리 ', phone: '02-1234-5678' }))!;
    expect([c.title, c.phone]).toEqual(['대리', '02-1234-5678']);
    expect(parseLinkClaims(claims())!.title).toBeNull();
    expect(parseLinkClaims(claims({ title: 'x'.repeat(31) }))!.title).toBeNull();
    expect(parseLinkClaims(claims({ title: '<팀장>' }))!.title).toBe('팀장');
    expect(parseLinkClaims(claims({ title: 3 }))).toBeNull();
    expect(parseLinkClaims(claims({ phone: ['02'] }))).toBeNull();
  });
  it('처음 온 직원 — 동의 뒤 만들 때 직위·전화를 함께 넣는다', async () => {
    const w = world();
    const out = await finishLinkLogin(SLUG, tokenOf(claims({ title: '대리', phone: '02-1234-5678' })), ioOf(w), SECRET);
    expect(w.created).toEqual([]);
    await finishConsent(out.pending, true, ioOf(w), SECRET);
    expect(w.created).toEqual([{ email: 'hong@kfia.or.kr', departmentId: GENERAL, jobTitle: '대리', phone: '02-1234-5678' }]);
  });
  it('있는 직원 — 로그인마다 빈 칸 채우기를 부르고(덮지 않는 것은 DB 몫), 못 써도 들어간다', async () => {
    const w = world();
    const u = addUser(w, {}, 'E1001');
    const out = await finishLinkLogin(SLUG, tokenOf(claims({ title: '대리' })), ioOf(w), SECRET);
    expect(out.session).toBeDefined();
    expect(w.profiles).toEqual([{ userId: u.id, jobTitle: '대리', phone: null }]);
    const w2 = world({ profileFails: true });
    addUser(w2, {}, 'E1001');
    const out2 = await finishLinkLogin(SLUG, tokenOf(claims({ phone: '02-1' })), ioOf(w2), SECRET);
    expect(out2.session).toBeDefined();
    expect(w2.events).toContain('report:profile:write_failed');
  });
  it('직위·전화가 없으면 부르지 않는다, 동의를 거친 있는 직원도 채운다', async () => {
    const w = world();
    addUser(w, {}, 'E1001');
    await finishLinkLogin(SLUG, tokenOf(claims()), ioOf(w), SECRET);
    expect(w.profiles).toEqual([]);
    const w2 = world();
    const u = addUser(w2, { sso_consent_version: null });
    const out = await finishLinkLogin(SLUG, tokenOf(claims({ phone: '02-9' })), ioOf(w2), SECRET);
    await finishConsent(out.pending, true, ioOf(w2), SECRET);
    expect(w2.profiles).toEqual([{ userId: u.id, jobTitle: null, phone: '02-9' }]);
  });
});
