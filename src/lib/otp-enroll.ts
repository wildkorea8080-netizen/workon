// src/lib/otp-enroll.ts
// 2단계 인증(0148) 등록·켜기·끄기·관리자 풀기. 라우트는 이 파일의 결과(상태 코드·안내 글)를 그대로 돌려준다.
//
// - 등록 시작: 지금 비밀번호를 확인한 뒤 새 키를 만들어 **암호화해** 두고(아직 켜지 않음) 키·인증 앱 주소·QR을 한 번 돌려준다. 다시 시작하면 앞 키는 버린다.
// - 켜기: 그 키로 만든 숫자를 한 번 맞혀야 켠다(인증 앱에 제대로 들어갔는지).
// - 끄기: 지금 비밀번호와 인증 숫자 둘 다. 틀리면 로그인 실패로 센다(열린 화면을 주운 사람이 끄지 못하게).
// - 관리자 풀기: 휴대폰을 잃은 직원 — 칸 셋을 비운다.

import QRCode from 'qrcode';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { encryptApiKey, EncryptionKeyMissingError } from '@/lib/crypto';
import { canSignIn } from '@/lib/user-withdrawal';
import { noteSignInFailure, signInAllowed, throttleDeps } from '@/lib/sign-in-throttle';
import { passwordChangeDeps } from '@/lib/password-change';
import { LOCKED_MESSAGE } from '@/lib/sign-in-lock-spec';
import { checkOtpCode, otpGateDeps } from '@/lib/otp-gate';
import { OTP_BUSY_MESSAGE, OTP_INVALID_MESSAGE, OTP_ISSUER } from '@/lib/otp-spec';
import { generateTotpSecret, otpauthUri } from '@/lib/totp';

export type OtpFail = { ok: false; status: number; message: string };
const fail = (status: number, message: string): OtpFail => ({ ok: false, status, message });
const UNREAD = fail(503, '지금 2단계 인증 정보를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
const CLEARED = { totp_secret: null, totp_enabled_at: null, totp_last_step: null, totp_try_ms: null };

export async function otpStatus(userId: string): Promise<{ ok: true; enabled: boolean; enabledAt: string | null } | OtpFail> {
  const { data, error } = await supabaseAdmin.from('users').select('totp_enabled_at').eq('id', userId).maybeSingle();
  if (error || !data) return UNREAD;
  const at = (data as { totp_enabled_at?: string | null }).totp_enabled_at ?? null;
  return { ok: true, enabled: Boolean(at), enabledAt: at };
}

/** 등록 시작 — 지금 비밀번호를 다시 확인한다(열린 화면을 주운 사람이 자기 인증 앱을 등록해 본인을 잠그지 못하게) */
export async function startOtpSetup(userId: string, account: string, password: unknown, ip: string | null): Promise<{ ok: true; secret: string; uri: string; qr: string } | OtpFail> {
  const status = await otpStatus(userId);
  if (!status.ok) return status;
  if (status.enabled) return fail(409, '이미 2단계 인증을 쓰고 있습니다. 바꾸려면 먼저 끈 뒤 다시 등록해 주세요.');
  const who = await verifyPassword(userId, password, ip);
  if (!who.ok) return who;
  const secret = generateTotpSecret();
  let stored: string;
  try {
    stored = encryptApiKey(secret);
  } catch (err) {
    if (err instanceof EncryptionKeyMissingError) return fail(503, '서버에 암호화 키가 없어 2단계 인증을 등록할 수 없습니다. 서비스 운영자에게 문의해 주세요.');
    throw err;
  }
  // 켜지 않은 계정만 — 그 사이 켰으면 키를 덮지 않는다
  const { data, error } = await supabaseAdmin
    .from('users').update({ totp_secret: stored, totp_last_step: null }).eq('id', userId).is('totp_enabled_at', null).select('id');
  if (error) return UNREAD;
  if ((data ?? []).length === 0) return fail(409, '이미 2단계 인증을 쓰고 있습니다.');
  const uri = otpauthUri(secret, account, OTP_ISSUER);
  const svg = await QRCode.toString(uri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return { ok: true, secret, uri, qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` };
}

export async function enableOtp(userId: string, code: unknown): Promise<{ ok: true; enabledAt: string } | OtpFail> {
  const deps = otpGateDeps();
  const state = await deps.read(userId).catch(() => 'unavailable' as const);
  if (state === 'unavailable') return UNREAD;
  if (state.enabled) return fail(409, '이미 2단계 인증을 쓰고 있습니다.');
  if (!state.secret) return fail(400, '먼저 등록을 시작해 주세요.');
  let matched: boolean;
  try { matched = await checkOtpCode(deps, userId, state, code); } catch { return UNREAD; }
  if (!matched) return fail(400, OTP_INVALID_MESSAGE);
  const enabledAt = new Date(deps.now()).toISOString();
  const { data, error } = await supabaseAdmin.from('users').update({ totp_enabled_at: enabledAt }).eq('id', userId).is('totp_enabled_at', null).not('totp_secret', 'is', null).select('id');
  if (error) return UNREAD;
  if ((data ?? []).length === 0) return fail(409, '등록 정보가 바뀌었습니다. 처음부터 다시 등록해 주세요.');
  return { ok: true, enabledAt };
}

/** 지금 비밀번호 확인 — 로그인과 같은 두 길. 틀리면 로그인 실패로 센다 */
async function verifyPassword(userId: string, password: unknown, ip: string | null): Promise<{ ok: true; email: string } | OtpFail> {
  if (typeof password !== 'string' || !password) return fail(400, '지금 비밀번호를 입력해 주세요.');
  const throttle = throttleDeps();
  const deps = passwordChangeDeps(throttle);
  const row = await deps.readUser(userId);
  if (row === 'error') return UNREAD;
  if (!row || !row.email || !canSignIn(row)) return fail(404, '계정을 찾을 수 없습니다.');
  if (!(await signInAllowed(throttle, 'user', row.email, ip))) return fail(429, LOCKED_MESSAGE);
  const authId = await deps.verifyAuth(row.email, password).catch(() => 'unavailable' as const);
  const viaAuth = authId === userId;
  const viaHash = !viaAuth && Boolean(row.password_hash) && (await deps.compareHash(password, row.password_hash!).catch(() => false));
  if (!viaAuth && !viaHash && authId === 'unavailable') return UNREAD;
  if (!viaAuth && !viaHash) {
    await noteSignInFailure(throttle, 'user', row.email, ip);
    return fail(400, '지금 비밀번호가 맞지 않습니다.');
  }
  return { ok: true, email: row.email };
}

export async function disableOtp(userId: string, input: { password: unknown; code: unknown }, ip: string | null): Promise<{ ok: true } | OtpFail> {
  const deps = otpGateDeps();
  const state = await deps.read(userId).catch(() => 'unavailable' as const);
  if (state === 'unavailable') return UNREAD;
  if (!state.enabled) return fail(409, '2단계 인증을 쓰고 있지 않습니다.');
  const who = await verifyPassword(userId, input.password, ip);
  if (!who.ok) return who;
  let matched: boolean;
  try {
    if (!(await deps.claimTry(userId))) return fail(429, OTP_BUSY_MESSAGE);
    matched = await checkOtpCode(deps, userId, state, input.code);
  } catch { return UNREAD; }
  if (!matched) {
    await noteSignInFailure(throttleDeps(), 'user', who.email, ip);
    return fail(400, OTP_INVALID_MESSAGE);
  }
  const { error } = await supabaseAdmin.from('users').update(CLEARED).eq('id', userId);
  return error ? UNREAD : { ok: true };
}

/** 관리자 풀기 — 켠 적이 없으면 409 */
export async function resetOtp(userId: string): Promise<{ ok: true } | OtpFail> {
  const { data, error } = await supabaseAdmin.from('users').update(CLEARED).eq('id', userId).not('totp_secret', 'is', null).select('id');
  if (error) return UNREAD;
  if ((data ?? []).length === 0) return fail(409, '이 직원은 2단계 인증을 쓰고 있지 않습니다.');
  return { ok: true };
}
