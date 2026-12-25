// src/lib/otp-gate.ts
// 2단계 인증(0148) — 로그인의 둘째 확인과 등록·끄기가 함께 쓰는 판정.
//
// - 켜지 않은 계정은 그대로 통과한다. 켠 계정은 숫자가 없으면 'required'(실패로 세지 않음), 틀리면 'invalid'(로그인 실패로 센다).
// - 한 번 받은 숫자는 다시 받지 않는다 — 받은 시간 칸을 조건부로 적는다(`claimStep`, 더 뒤의 칸만).
// - 계정을 못 읽거나 키를 풀지 못하면 'unavailable' — 통과시키지 않는다(닫힘). 실패로도 세지 않는다.

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { decryptApiKey } from '@/lib/crypto';
import { cleanOtpCode, OTP_TRY_INTERVAL_MS } from '@/lib/otp-spec';
import { verifyTotp } from '@/lib/totp';

export type OtpState = { enabled: boolean; secret: string | null; lastStep: number | null };
export type OtpGateResult = 'pass' | 'required' | 'invalid' | 'busy' | 'unavailable';

export interface OtpGateDeps {
  /** 그 계정의 2단계 인증 상태(키는 풀어서). 못 읽거나 못 풀면 'unavailable' */
  read(userId: string): Promise<OtpState | 'unavailable'>;
  /**
   * 숫자를 확인할 차례를 차지한다 — 계정마다 3초에 한 번(조건부 갱신이라 동시에 온 요청 중 하나만 참).
   * 실패 잠금은 '세고 → 확인하고 → 적는' 순서라, 이것이 없으면 서로 다른 숫자를 한꺼번에 보내 5번 제한을 건너뛴다
   */
  claimTry(userId: string): Promise<boolean>;
  /** 받은 시간 칸을 적는다 — 이미 그 칸이나 더 뒤의 칸을 받았으면 false */
  claimStep(userId: string, step: number): Promise<boolean>;
  now(): number;
}

/** 숫자 확인 — 맞고 처음 받는 숫자면 true */
export async function checkOtpCode(deps: OtpGateDeps, userId: string, state: OtpState, rawCode: unknown): Promise<boolean> {
  const code = cleanOtpCode(rawCode);
  if (!code || !state.secret) return false;
  const step = verifyTotp(state.secret, code, deps.now());
  if (step === null) return false;
  if (state.lastStep !== null && step <= state.lastStep) return false;
  return deps.claimStep(userId, step);
}

export async function otpGate(deps: OtpGateDeps, userId: string, rawCode: unknown): Promise<OtpGateResult> {
  let state: OtpState | 'unavailable';
  try { state = await deps.read(userId); } catch { return 'unavailable'; }
  if (state === 'unavailable') return 'unavailable';
  if (!state.enabled) return 'pass';
  if (!state.secret) return 'unavailable';
  if (rawCode === undefined || rawCode === null || rawCode === '' || rawCode === 'undefined') return 'required';
  try {
    if (!(await deps.claimTry(userId))) return 'busy';
    return (await checkOtpCode(deps, userId, state, rawCode)) ? 'pass' : 'invalid';
  } catch {
    return 'unavailable';
  }
}

export function otpGateDeps(): OtpGateDeps {
  return {
    async read(userId) {
      const { data, error } = await supabaseAdmin.from('users').select('totp_secret, totp_enabled_at, totp_last_step').eq('id', userId).maybeSingle();
      if (error) return 'unavailable';
      const row = data as { totp_secret?: string | null; totp_enabled_at?: string | null; totp_last_step?: number | string | null } | null;
      if (!row) return { enabled: false, secret: null, lastStep: null };
      let secret: string | null = null;
      if (row.totp_secret) {
        // 풀지 못하면 빈 글이 온다(던지지 않는다) — 켠 계정인데 키가 없으면 otpGate가 'unavailable'로 닫는다
        try { secret = decryptApiKey(row.totp_secret) || null; } catch { secret = null; }
      }
      const last = row.totp_last_step === null || row.totp_last_step === undefined ? null : Number(row.totp_last_step);
      return { enabled: Boolean(row.totp_enabled_at), secret, lastStep: Number.isFinite(last as number) ? last : null };
    },
    async claimTry(userId) {
      // 시각은 숫자(밀리초)로 둔다 — 필터 글에 따옴표·콜론이 들어가지 않게(받은 시간 칸 `claimStep`과 같은 꼴)
      const now = Date.now();
      const { data, error } = await supabaseAdmin
        .from('users')
        .update({ totp_try_ms: now })
        .eq('id', userId)
        .or(`totp_try_ms.is.null,totp_try_ms.lt.${now - OTP_TRY_INTERVAL_MS}`)
        .select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async claimStep(userId, step) {
      const { data, error } = await supabaseAdmin
        .from('users')
        .update({ totp_last_step: step })
        .eq('id', userId)
        .or(`totp_last_step.is.null,totp_last_step.lt.${step}`)
        .select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    now: () => Date.now(),
  };
}
