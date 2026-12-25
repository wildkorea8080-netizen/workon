import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { base32Decode, base32Encode, generateTotpSecret, otpauthUri, totpAt, totpStep, verifyTotp } from '@/lib/totp';
import { checkOtpCode, otpGate, type OtpGateDeps, type OtpState } from '@/lib/otp-gate';
import { cleanOtpCode, OTP_INVALID, OTP_REQUIRED } from '@/lib/otp-spec';
import { SECURITY_EVENT_LABELS } from '@/lib/security-event-text';
import { API_ROUTES } from '@/lib/api-route-ids';

/**
 * 2단계 인증 — 인증 앱 OTP(2026-12-25, 0148 — 3차 묶음 C6). 직원이 각자 켠다(기관 강제는 아직 없음).
 * 비밀번호가 맞은 뒤 6자리 숫자를 한 번 더 묻고, 틀리면 로그인 실패로 센다(30분 5번 잠금이 그대로 걸린다).
 * 기관 계정(SSO)·그룹웨어 링크 로그인에는 묻지 않는다. 휴대폰을 잃으면 관리자가 푼다.
 */

// RFC 6238 부록 B의 SHA-1 키("12345678901234567890")
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('인증 숫자 계산', () => {
  it('RFC 6238 시험 값과 같다(6자리)', () => {
    expect(totpAt(RFC_SECRET, totpStep(59_000))).toBe('287082');
    expect(totpAt(RFC_SECRET, totpStep(1111111109_000))).toBe('081804');
    expect(totpAt(RFC_SECRET, totpStep(1234567890_000))).toBe('005924');
    expect(totpAt(RFC_SECRET, totpStep(2000000000_000))).toBe('279037');
  });

  it('base32는 오가고, 틀린 글자는 null', () => {
    const bytes = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255, 7]);
    expect(base32Decode(base32Encode(bytes))?.equals(bytes)).toBe(true);
    expect(base32Decode('abcd 2345')).not.toBeNull();
    expect(base32Decode('A1B8')).toBeNull();
    expect(base32Decode('')).toBeNull();
    expect(generateTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(generateTotpSecret()).not.toBe(generateTotpSecret());
  });

  it('앞뒤 한 칸까지 받고 그 칸을 돌려준다. 두 칸 밖·꼴이 틀린 숫자는 null', () => {
    const now = 1234567890_000;
    const step = totpStep(now);
    expect(verifyTotp(RFC_SECRET, '005924', now)).toBe(step);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1)!, now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 1)!, now)).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 2)!, now)).toBeNull();
    for (const bad of ['', '12345', '1234567', 'abcdef', '005 924']) expect(verifyTotp(RFC_SECRET, bad, now)).toBeNull();
    expect(verifyTotp('!!!', '005924', now)).toBeNull();
  });

  it('인증 앱 주소', () => {
    const uri = otpauthUri('ABCDEFGH', 'hong@example.kr', 'WORKON');
    expect(uri.startsWith('otpauth://totp/WORKON:hong%40example.kr?secret=ABCDEFGH&issuer=WORKON')).toBe(true);
    expect(uri).toContain('digits=6');
    expect(uri).toContain('period=30');
  });

  it('입력 다듬기 — 띄어쓰기·줄표는 떼고 6자리만', () => {
    expect(cleanOtpCode(' 123 456 ')).toBe('123456');
    expect(cleanOtpCode('123-456')).toBe('123456');
    for (const bad of ['12345', '1234567', '12a456', 123456, null, undefined]) expect(cleanOtpCode(bad)).toBeNull();
  });
});

const NOW = 1234567890_000;
function deps(state: OtpState | 'unavailable', over: Partial<OtpGateDeps> = {}) {
  const claimed: number[] = [];
  let last = state === 'unavailable' ? null : state.lastStep;
  const d: OtpGateDeps = {
    read: async () => state,
    claimTry: async () => true,
    claimStep: async (_id, step) => { if (last !== null && step <= last) return false; last = step; claimed.push(step); return true; },
    now: () => NOW,
    ...over,
  };
  return { d, claimed };
}
const ON: OtpState = { enabled: true, secret: RFC_SECRET, lastStep: null };

describe('로그인의 둘째 확인', () => {
  it('켜지 않은 계정은 그대로 통과한다(등록만 시작한 계정 포함)', async () => {
    expect(await otpGate(deps({ enabled: false, secret: null, lastStep: null }).d, 'u', undefined)).toBe('pass');
    expect(await otpGate(deps({ enabled: false, secret: RFC_SECRET, lastStep: null }).d, 'u', undefined)).toBe('pass');
  });

  it('켠 계정은 숫자가 없으면 required, 틀리면 invalid, 맞으면 pass', async () => {
    for (const none of [undefined, null, '', 'undefined']) expect(await otpGate(deps(ON).d, 'u', none)).toBe('required');
    expect(await otpGate(deps(ON).d, 'u', '000000')).toBe('invalid');
    expect(await otpGate(deps(ON).d, 'u', 'abc')).toBe('invalid');
    const ok = deps(ON);
    expect(await otpGate(ok.d, 'u', '005 924')).toBe('pass');
    expect(ok.claimed).toEqual([totpStep(NOW)]);
  });

  it('한 번 받은 숫자는 다시 받지 않는다', async () => {
    const d = deps(ON);
    expect(await otpGate(d.d, 'u', '005924')).toBe('pass');
    expect(await otpGate(d.d, 'u', '005924')).toBe('invalid');
    // 이미 더 뒤의 칸을 받았으면 앞 칸의 숫자도 받지 않는다
    expect(await otpGate(deps({ ...ON, lastStep: totpStep(NOW) + 1 }).d, 'u', '005924')).toBe('invalid');
    // 거의 동시에 온 같은 숫자 — 적기에서 진 쪽은 받지 않는다
    expect(await checkOtpCode({ ...deps(ON).d, claimStep: async () => false }, 'u', ON, '005924')).toBe(false);
  });

  it('방금 확인한 계정은 busy — 숫자를 보지 않는다(동시에 여러 숫자를 보내 실패 잠금을 건너뛰지 못하게)', async () => {
    const d = deps(ON, { claimTry: async () => false });
    expect(await otpGate(d.d, 'u', '005924')).toBe('busy');
    expect(d.claimed).toEqual([]);
    // 숫자가 없으면 차례를 쓰지 않는다
    let tries = 0;
    expect(await otpGate(deps(ON, { claimTry: async () => { tries += 1; return true; } }).d, 'u', undefined)).toBe('required');
    expect(tries).toBe(0);
  });

  it('계정을 못 읽거나 키가 없거나 적다가 실패하면 통과시키지 않는다(unavailable)', async () => {
    expect(await otpGate(deps('unavailable').d, 'u', '005924')).toBe('unavailable');
    expect(await otpGate(deps(ON, { read: async () => { throw new Error('db'); } }).d, 'u', '005924')).toBe('unavailable');
    expect(await otpGate(deps({ enabled: true, secret: null, lastStep: null }).d, 'u', '005924')).toBe('unavailable');
    expect(await otpGate(deps(ON, { claimStep: async () => { throw new Error('db'); } }).d, 'u', '005924')).toBe('unavailable');
  });
});

describe('연결', () => {
  const read = (p: string) => readFileSync(p, 'utf8');

  it('로그인 두 길 모두 실패 기록을 지우기 전에 둘째 확인을 한다', () => {
    const src = read('src/lib/nextAuthOptions.ts');
    expect(src).toContain("otp: { label: 'OTP', type: 'text' }");
    const gates = [...src.matchAll(/await secondFactor\(/g)].map((m) => m.index!);
    const clears = [...src.matchAll(/await noteSignInSuccess\(throttle, 'user', credentials\.email\)/g)].map((m) => m.index!);
    expect(gates.length).toBe(2);
    expect(clears.length).toBe(2);
    // 길마다: 둘째 확인 → 실패 기록 지우기 (거꾸로면 틀린 숫자가 세어지지 않아 6자리를 끝없이 맞춰 볼 수 있다)
    expect(gates[0]).toBeLessThan(clears[0]);
    expect(gates[1]).toBeLessThan(clears[1]);
    expect(clears[0]).toBeLessThan(gates[1]);
    // Auth 길: 실패 기록은 이 기관 직원으로 확인된 뒤에만 지운다(users 행이 없는 같은 이메일의 Auth 계정이 실패 수를 0으로 돌리지 못하게)
    expect(src.indexOf('const decision = decideSignIn(existingUser ?? null')).toBeLessThan(clears[1]);
    expect(src).toMatch(/gate === 'busy'\) throw new Error\(OTP_BUSY\)/);
    // 틀린 숫자는 로그인 실패로 세고, 숫자가 필요하다는 것은 세지 않는다
    const fn = src.slice(src.indexOf('const secondFactor'), src.indexOf('const lock = await signInLock'));
    expect(fn).toMatch(/'invalid'[\s\S]*noteSignInFailure[\s\S]*OTP_INVALID/);
    expect(fn).toMatch(/'required'[\s\S]*OTP_REQUIRED/);
    expect(fn.slice(fn.indexOf("'required'"), fn.indexOf("'invalid'"))).not.toContain('noteSignInFailure');
    expect(fn).toMatch(/'unavailable'[\s\S]*AUTH_UNAVAILABLE/);
    expect(OTP_REQUIRED).not.toBe(OTP_INVALID);
  });

  it('로그인 화면은 숫자가 필요하면 칸을 보이고 숫자와 함께 다시 보낸다', () => {
    const ui = read('src/components/auth/LoginForm.tsx');
    expect(ui).toContain('OTP_REQUIRED');
    expect(ui).toContain('OTP_INVALID_MESSAGE');
    expect(ui).toMatch(/signIn\('credentials', \{ redirect: false, email, password, \.\.\.\(otpNeeded \? \{ otp \} : \{\}\) \}\)/);
    expect(ui).toContain('autoComplete="one-time-code"');
  });

  it('마이그레이션 0148 — 칸 셋과 켠 계정에는 키가 있어야 한다는 CHECK', () => {
    const sql = read('supabase/migrations/0148_user_totp.sql');
    for (const c of ['totp_secret', 'totp_enabled_at', 'totp_last_step', 'totp_try_ms']) expect(sql).toContain(c);
    expect(sql).toContain('totp_enabled_at IS NULL OR totp_secret IS NOT NULL');
  });

  it('등록·켜기·끄기는 본인만(대리 접근 막음), 키는 암호화해 두고 응답에 암호문을 싣지 않는다', () => {
    const lib = read('src/lib/otp-enroll.ts');
    expect(lib).toContain('encryptApiKey(');
    const setup = read('src/app/api/my/otp/setup/route.ts');
    const enable = read('src/app/api/my/otp/enable/route.ts');
    const mine = read('src/app/api/my/otp/route.ts');
    for (const r of [setup, enable, mine]) { expect(r).toContain('getServerAuthSession'); expect(r).toContain('isImpersonating'); }
    // 등록 시작도 지금 비밀번호를 확인한다
    expect(lib).toMatch(/startOtpSetup[\s\S]*?verifyPassword\(userId, password, ip\)/);
    // 끄기는 지금 비밀번호와 인증 숫자 둘 다
    expect(lib).toMatch(/disableOtp[\s\S]*verifyPassword[\s\S]*checkOtpCode/);
    for (const t of ['otp_enabled', 'otp_disabled', 'otp_reset_by_admin'] as const) expect(SECURITY_EVENT_LABELS[t]).toBeTruthy();
    for (const p of ['my/otp', 'my/otp/setup', 'my/otp/enable', 'users/[id]/otp']) expect(API_ROUTES).toContain(p);
  });

  it('관리자 풀기 — 관리 범위 직원만, 보안 로그 high. 사용자 목록은 켠 여부만 싣는다(키 없음)', () => {
    const route = read('src/app/api/users/[id]/otp/route.ts');
    expect(route).toContain('isAdminSession(session)');
    expect(route).toContain('managedDepartmentIdsOr503');
    expect(route).toMatch(/'otp_reset_by_admin',[\s\S]{0,200}'high'/);
    const list = read('src/app/api/users/route.ts');
    expect(list).toContain('totp_enabled_at');
    expect(list).not.toContain('totp_secret');
    expect(list).toContain('otp_enabled');
    expect(read('src/components/admin/UsersManager.tsx')).toContain('2단계 인증 풀기');
    expect(read('src/app/my/password/page.tsx')).toContain('MyOtp');
  });
});
