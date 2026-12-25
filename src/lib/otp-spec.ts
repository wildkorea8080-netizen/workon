// src/lib/otp-spec.ts
// 2단계 인증(인증 앱 OTP, 0148)의 화면 공용 값 — 아무것도 가져오지 않는 잎 파일.

/** 로그인이 던지는 값 — 비밀번호는 맞았고 인증 숫자가 필요하다(실패로 세지 않음) */
export const OTP_REQUIRED = 'OTP_REQUIRED';
/** 인증 숫자가 틀렸다(로그인 실패로 센다) */
export const OTP_INVALID = 'OTP_INVALID';
export const OTP_REQUIRED_MESSAGE = '인증 앱에 보이는 6자리 숫자를 입력해 주세요.';
export const OTP_INVALID_MESSAGE = '인증 숫자가 맞지 않습니다. 인증 앱의 지금 숫자를 다시 입력해 주세요.';
/** 방금 확인한 계정이다 — 잠깐 뒤 다시(실패로 세지 않음). 동시에 여러 숫자를 보내는 것을 막는다 */
export const OTP_BUSY = 'OTP_BUSY';
export const OTP_BUSY_MESSAGE = '방금 확인했습니다. 몇 초 뒤 인증 앱의 숫자를 다시 입력해 주세요.';
/** 숫자 확인 사이의 최소 간격 */
export const OTP_TRY_INTERVAL_MS = 3_000;
export const OTP_ISSUER = 'WORKON';

/** 입력을 6자리 숫자로 — 띄어쓰기·줄표는 떼고, 아니면 null */
export function cleanOtpCode(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const digits = v.replace(/[\s-]/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}
