// src/lib/totp.ts
// 인증 앱 숫자(TOTP, RFC 6238 — HMAC-SHA1·30초·6자리) 계산. Node `crypto`만 쓴다(새 의존 없음). DB·환경 값을 모른다.

import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

export const TOTP_STEP_SECONDS = 30;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** 틀린 글자가 있으면 null */
export function base32Decode(text: string): Buffer | null {
  const clean = text.replace(/[\s=-]/g, '').toUpperCase();
  if (!clean) return null;
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) return null;
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

/** 새 인증 키(160비트) — base32 32자 */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export const totpStep = (nowMs: number) => Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);

/** 그 시간 칸의 6자리 숫자. 키가 틀린 꼴이면 null */
export function totpAt(secret: string, step: number): string | null {
  const key = base32Decode(secret);
  if (!key || key.length < 10) return null;
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

/**
 * 숫자가 맞으면 그 시간 칸, 아니면 null. 앞뒤 한 칸(±30초)까지 받는다(휴대폰 시계 차이).
 * 비교는 같은 시간 비교
 */
export function verifyTotp(secret: string, code: string, nowMs: number, window = 1): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = totpStep(nowMs);
  let found: number | null = null;
  for (let d = -window; d <= window; d += 1) {
    const expected = totpAt(secret, now + d);
    if (expected && timingSafeEqual(Buffer.from(expected), Buffer.from(code)) && found === null) found = now + d;
  }
  return found;
}

/** 인증 앱이 읽는 주소(QR에 담는다) */
export function otpauthUri(secret: string, account: string, issuer: string): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${TOTP_STEP_SECONDS}`;
}
