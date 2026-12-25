import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';

/**
 * 2단계 인증(0148)을 실제 로그인 함수(`authOptions`의 authorize)로 돌려 본다 — 두 로그인 길 모두.
 * 켠 계정: 숫자가 없으면 OTP_REQUIRED(실패로 세지 않고, 실패 기록도 지우지 않는다), 틀리면 OTP_INVALID(실패로 센다),
 * 맞으면 들어온다. 확인하지 못하면 AUTH_UNAVAILABLE(들이지 않는다). 켜지 않은 계정은 예전 그대로.
 */

const state = vi.hoisted(() => ({
  auth: { data: { user: null }, error: { status: 400, message: 'Invalid login credentials' } } as { data: { user: unknown }; error: unknown },
  usersRow: null as unknown,
  otp: { enabled: false, secret: null, lastStep: null } as unknown,
  tryOk: true,
  failures: [] as string[], successes: [] as string[], records: [] as string[],
}));

vi.mock('@/lib/config', async (orig) => ({ ...(await orig<typeof import('@/lib/config')>()), NEXTAUTH_SECRET: 'x' }));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => {}) }));
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithPassword: async () => state.auth } } }));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: { from: () => { const b: Record<string, unknown> = {}; for (const n of ['select', 'eq']) b[n] = () => b; b.maybeSingle = async () => ({ data: state.usersRow, error: null }); return b; } },
}));
vi.mock('@/lib/sign-in-throttle', async (orig) => ({
  ...(await orig<typeof import('@/lib/sign-in-throttle')>()),
  throttleDeps: () => ({}),
  signInLock: async () => null,
  noteSignInFailure: async (_d: unknown, _s: unknown, email: string) => { state.failures.push(email); },
  noteSignInSuccess: async (_d: unknown, _s: unknown, email: string) => { state.successes.push(email); },
}));
vi.mock('@/lib/sign-in-record', () => ({ signInRecordDeps: () => ({}), recordSignIn: async (_d: unknown, input: { outcome: string }) => { state.records.push(input.outcome); } }));
vi.mock('@/lib/dormant-lock', () => ({ dormantDeps: () => ({}), lockIfDormant: async () => false }));
vi.mock('@/lib/sso-only', () => ({ passwordLoginBlocked: async () => false }));
vi.mock('@/lib/otp-gate', async (orig) => ({
  ...(await orig<typeof import('@/lib/otp-gate')>()),
  otpGateDeps: () => ({ read: async () => state.otp, claimTry: async () => state.tryOk, claimStep: async () => true, now: () => Date.now() }),
}));

import { authOptions } from '@/lib/nextAuthOptions';
import { AUTH_UNAVAILABLE } from '@/lib/auth-unavailable';
import { OTP_BUSY, OTP_INVALID, OTP_REQUIRED } from '@/lib/otp-spec';
import { generateTotpSecret, totpAt, totpStep } from '@/lib/totp';

const authorize = (otp?: string) =>
  (authOptions.providers[0] as unknown as { options: { authorize: (c: unknown, r: unknown) => Promise<unknown> } })
    .options.authorize({ email: 'kim@org.go.kr', password: 'Pass-word1', ...(otp === undefined ? {} : { otp }) }, { headers: {} });

const SECRET = generateTotpSecret();
const nowCode = () => totpAt(SECRET, totpStep(Date.now()))!;
const wrongCode = () => (nowCode() === '000000' ? '111111' : '000000');
const row = { id: 'u1', email: 'kim@org.go.kr', role: 'USER', full_name: '김', department_id: 'd1', password_hash: bcrypt.hashSync('Pass-word1', 4), is_active: true, deleted_at: null };

const paths: [string, () => void][] = [
  ['저장해 둔 비밀번호 길', () => { state.auth = { data: { user: null }, error: { status: 400, message: 'Invalid login credentials' } }; }],
  ['Supabase Auth 길', () => { state.auth = { data: { user: { id: 'u1', email: 'kim@org.go.kr', user_metadata: {} } }, error: null }; }],
];

beforeEach(() => {
  state.usersRow = row;
  state.otp = { enabled: true, secret: SECRET, lastStep: null };
  state.tryOk = true;
  state.failures = []; state.successes = []; state.records = [];
});

describe.each(paths)('%s', (_name, use) => {
  beforeEach(use);

  it('켠 계정에 숫자가 없으면 OTP_REQUIRED — 실패로 세지 않고 실패 기록도 지우지 않는다', async () => {
    await expect(authorize()).rejects.toThrow(OTP_REQUIRED);
    expect(state.failures).toEqual([]);
    expect(state.successes).toEqual([]);
    expect(state.records).toEqual([]);
  });

  it('틀린 숫자는 OTP_INVALID — 로그인 실패로 센다', async () => {
    await expect(authorize(wrongCode())).rejects.toThrow(OTP_INVALID);
    expect(state.failures).toEqual(['kim@org.go.kr']);
    expect(state.successes).toEqual([]);
    expect(state.records).toEqual(['login_failed']);
  });

  it('방금 확인한 계정이면 OTP_BUSY — 맞는 숫자여도 들이지 않고 실패로 세지도 않는다', async () => {
    state.tryOk = false;
    await expect(authorize(nowCode())).rejects.toThrow(OTP_BUSY);
    expect(state.failures).toEqual([]);
    expect(state.successes).toEqual([]);
  });

  it('맞는 숫자면 들어온다', async () => {
    expect(await authorize(nowCode())).toMatchObject({ id: 'u1', departmentId: 'd1' });
    expect(state.failures).toEqual([]);
    expect(state.successes).toEqual(['kim@org.go.kr']);
    expect(state.records).toEqual(['login']);
  });

  it('2단계 인증 정보를 확인하지 못하면 들이지 않는다(실패로 세지도 않는다)', async () => {
    state.otp = 'unavailable';
    await expect(authorize(nowCode())).rejects.toThrow(AUTH_UNAVAILABLE);
    expect(state.failures).toEqual([]);
    expect(state.records).toEqual([]);
  });

  it('켜지 않은 계정은 숫자 없이 예전처럼 들어온다', async () => {
    state.otp = { enabled: false, secret: null, lastStep: null };
    expect(await authorize()).toMatchObject({ id: 'u1' });
    expect(state.records).toEqual(['login']);
  });
});
