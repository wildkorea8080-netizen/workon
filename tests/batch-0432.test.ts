import { readFileSync } from 'fs';
import { createSign, generateKeyPairSync } from 'crypto';
import { describe, expect, it, vi } from 'vitest';

/**
 * 2026-12-14 — 기관 SSO를 NAVER WORKS에 잇기. 첫 도입 기관(한국식품산업협회)의 그룹웨어(유와이즈원 wiseOne)가 NAVER WORKS와
 * 연동되어 있다. NAVER WORKS는 표준 OIDC지만 발견 문서가 테넌트 경로(`https://auth.worksmobile.com/{tenantId}/.well-known/…`)에 있고
 * 그 안의 issuer·id_token의 iss는 테넌트 없는 `https://auth.worksmobile.com`이라, 문서 issuer = 설정 주소만 받던 우리 SSO가 어느 값을
 * 넣어도 연결되지 않았다(문서를 못 찾거나 issuer_mismatch). 함께 로그아웃은 id_token_hint를 꼭 받아(우리는 id_token을 저장하지 않음) 막는다.
 */

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/config', () => ({ NEXTAUTH_SECRET: 'test-secret', NEXTAUTH_URL: 'https://workon.test', SUPABASE_DOCUMENTS_BUCKET: 'documents', NODA_API_URL: 'https://noda.test', NODA_API_KEY: '' }));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => {}) }));
vi.mock('@/lib/crypto', () => ({ decryptApiKey: (s: string) => s.replace(/^enc:/, ''), encryptApiKey: (s: string) => `enc:${s}`, EncryptionKeyMissingError: class extends Error {} }));

import {
  acceptedTokenIssuer, finishSso, saveSsoConfig, startSso, NAVER_WORKS_SINGLE_LOGOUT_MESSAGE, SSO_DEFAULT_LABEL,
  type SsoConfigRow, type SsoIo, type SsoUserRow,
} from '@/lib/org-sso';

const TENANT_ISSUER = 'https://auth.worksmobile.com/1111';
const TOKEN_ISSUER = 'https://auth.worksmobile.com';
const CLIENT = 'nw-client';
const ORG = 'org-1';
const NOW = Date.parse('2026-12-14T03:00:00Z');
const APP = 'https://workon.test';
const SECRET = 'test-secret';

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...(rsa.publicKey.export({ format: 'jwk' }) as Record<string, unknown>), kid: 'nw1', use: 'sig', alg: 'RS256' };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(claims: Record<string, unknown>): string {
  const head = `${b64({ alg: 'RS256', kid: 'nw1', typ: 'JWT' })}.${b64(claims)}`;
  return `${head}.${createSign('RSA-SHA256').update(head).sign(rsa.privateKey).toString('base64url')}`;
}

describe('발견 문서 issuer 받기', () => {
  it('같으면 그대로, 설정 주소가 그 바로 아래(같은 출처의 테넌트 경로)면 위 경로를 id_token iss로', () => {
    expect(acceptedTokenIssuer('https://login.example.com/t/v2.0', 'https://login.example.com/t/v2.0/')).toBe('https://login.example.com/t/v2.0');
    expect(acceptedTokenIssuer(TENANT_ISSUER, 'https://auth.worksmobile.com')).toBe(TOKEN_ISSUER);
    expect(acceptedTokenIssuer('https://auth.worksmobile.com/1111/x', 'https://auth.worksmobile.com/1111')).toBe('https://auth.worksmobile.com/1111');
  });
  it('다른 출처·옆 경로·아래 경로·글자 붙은 경로·http·글 아님은 받지 않는다', () => {
    expect(acceptedTokenIssuer(TENANT_ISSUER, 'https://evil.example.com')).toBeNull();
    expect(acceptedTokenIssuer(TENANT_ISSUER, 'https://auth.worksmobile.com/2222')).toBeNull();
    expect(acceptedTokenIssuer(TENANT_ISSUER, 'https://auth.worksmobile.com/1111/sub')).toBeNull();
    expect(acceptedTokenIssuer('https://auth.worksmobile.com11/x', 'https://auth.worksmobile.com')).toBeNull();
    expect(acceptedTokenIssuer('https://auth.worksmobile.com/1111x', 'https://auth.worksmobile.com/1111')).toBeNull();
    expect(acceptedTokenIssuer(TENANT_ISSUER, 'http://auth.worksmobile.com')).toBeNull();
    expect(acceptedTokenIssuer(TENANT_ISSUER, 123)).toBeNull();
  });
});

// ── NAVER WORKS 꼴의 가짜 계정 서비스(문서 예시 그대로 — 토큰 주소 인증은 client_secret_post만, RS256) ──
const config = (over: Partial<SsoConfigRow> = {}): SsoConfigRow => ({
  organization_id: ORG, issuer: TENANT_ISSUER, client_id: CLIENT, client_secret_encrypted: 'enc:shh', email_domains: ['kfia.or.kr'], enabled: true, button_label: null, updated_at: null, ...over,
});
const user: SsoUserRow = { id: 'u1', email: 'kim@kfia.or.kr', full_name: '김주무관', role: 'USER', department_id: 'd1', is_active: true, deleted_at: null, is_super_admin: false };

function naverWorks(tokenClaims: (nonce: string) => Record<string, unknown>) {
  const fetched: string[] = [];
  let nonce = '';
  let rand = 0;
  const io: SsoIo = {
    loadOrgBySlug: async (slug) => (slug === 'kfia' ? { id: ORG, slug, status: 'active' } : null),
    loadConfig: async () => config(),
    decrypt: (s) => s.replace(/^enc:/, ''),
    fetch: (async (input: string) => {
      const url = String(input);
      fetched.push(url);
      if (url === `${TENANT_ISSUER}/.well-known/openid-configuration`) {
        return new Response(JSON.stringify({
          issuer: TOKEN_ISSUER,
          authorization_endpoint: 'https://auth.worksmobile.com/oauth2/v2.0/authorize',
          token_endpoint: 'https://auth.worksmobile.com/oauth2/v2.0/token',
          jwks_uri: 'https://auth.worksmobile.com/oauth2/v2.0/certs/1111',
          end_session_endpoint: 'https://auth.worksmobile.com/oauth2/v2.0/logout',
          token_endpoint_auth_methods_supported: ['client_secret_post'],
          id_token_signing_alg_values_supported: ['RS256'],
          scopes_supported: ['openid', 'email', 'profile'],
        }));
      }
      if (url === 'https://auth.worksmobile.com/oauth2/v2.0/token') return new Response(JSON.stringify({ id_token: jwt(tokenClaims(nonce)), access_token: 'at' }));
      if (url === 'https://auth.worksmobile.com/oauth2/v2.0/certs/1111') return new Response(JSON.stringify({ keys: [jwk] }));
      return new Response('nope', { status: 404 });
    }) as unknown as typeof fetch,
    publicHost: async () => true,
    findUser: async () => user,
    lockIfDormant: async () => false,
    record: async () => {},
    mintSession: async () => 'SESSION',
    now: () => NOW,
    random: (n) => Buffer.alloc(n, ++rand),
  };
  return {
    io, fetched,
    async login() {
      const started = await startSso('kfia', io, APP, SECRET);
      const auth = new URL(started.redirect);
      nonce = auth.searchParams.get('nonce') ?? '';
      const q = new URLSearchParams({ code: 'CODE', state: auth.searchParams.get('state') ?? '' });
      return { auth, done: await finishSso(q, started.stateCookie, io, APP, SECRET) };
    },
  };
}
const nwClaims = (over: Record<string, unknown> = {}) => (nonce: string) => ({
  iss: TOKEN_ISSUER, aud: CLIENT, sub: '1234567890', exp: NOW / 1000 + 3600, iat: NOW / 1000 - 5, nonce, email: 'kim@kfia.or.kr', email_verified: true, ...over,
});

describe('NAVER WORKS로 로그인', () => {
  it('테넌트 경로를 설정하면 인가 주소로 보내고, 돌아와 iss가 위 경로인 id_token으로 직원 세션', async () => {
    const nw = naverWorks(nwClaims());
    const { auth, done } = await nw.login();
    expect(auth.origin + auth.pathname).toBe('https://auth.worksmobile.com/oauth2/v2.0/authorize');
    expect(auth.searchParams.get('scope')).toBe('openid email profile');
    expect(done).toEqual({ redirect: '/', session: 'SESSION' });
    expect(nw.fetched[0]).toBe(`${TENANT_ISSUER}/.well-known/openid-configuration`);
  });
  it('iss가 테넌트 경로·다른 곳이거나 aud가 다른 앱(다른 테넌트)이면 들이지 않는다', async () => {
    expect((await naverWorks(nwClaims({ iss: TENANT_ISSUER })).login()).done.redirect).toBe('/signin/kfia?error=sso_unavailable');
    expect((await naverWorks(nwClaims({ iss: 'https://evil.example.com' })).login()).done.redirect).toBe('/signin/kfia?error=sso_unavailable');
    expect((await naverWorks(nwClaims({ aud: 'other-tenant-app' })).login()).done.redirect).toBe('/signin/kfia?error=sso_unavailable');
  });
  it('허용 도메인 밖 이메일은 sso_domain', async () => {
    expect((await naverWorks(nwClaims({ email: 'kim@other.co.kr' })).login()).done.redirect).toBe('/signin/kfia?error=sso_domain');
  });
});

describe('설정 저장', () => {
  const input = (over: Record<string, unknown> = {}) => ({ issuer: TENANT_ISSUER, clientId: CLIENT, clientSecret: 'shh', emailDomains: ['kfia.or.kr'], enabled: true, ssoOnly: false, buttonLabel: SSO_DEFAULT_LABEL, groupClaim: null, groupMappings: [], adminGroups: [], singleLogout: false, ...over });
  const adminIo = () => {
    const nw = naverWorks(nwClaims());
    const upserts: Record<string, unknown>[] = [];
    return {
      upserts,
      io: { loadConfig: async () => null, fetch: nw.io.fetch, publicHost: nw.io.publicHost, now: () => NOW, encrypt: (s: string) => `enc:${s}`,
        upsert: async (row: Record<string, unknown>) => { upserts.push(row); return { ...config(), ...row } as SsoConfigRow; } },
    };
  };
  it('테넌트 경로로 켜진다', async () => {
    const a = adminIo();
    expect(await saveSsoConfig(ORG, 'admin', input(), a.io)).toMatchObject({ ok: true });
    expect(a.upserts[0]).toMatchObject({ issuer: TENANT_ISSUER, enabled: true });
  });
  it('함께 로그아웃은 켜지 않는다(id_token_hint 필수) — 저장하지 않음', async () => {
    const a = adminIo();
    expect(await saveSsoConfig(ORG, 'admin', input({ singleLogout: true }), a.io)).toEqual({ ok: false, status: 400, message: NAVER_WORKS_SINGLE_LOGOUT_MESSAGE });
    expect(a.upserts).toHaveLength(0);
  });
  it('설정 화면이 NAVER WORKS 주소 꼴을 안내한다', () => {
    expect(readFileSync('src/components/admin/OrgSsoPanel.tsx', 'utf8')).toContain('NAVER WORKS는 https://auth.worksmobile.com/');
  });
});
