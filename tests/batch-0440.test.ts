// 메일 보내기의 시간 제한(2026-12-15) — 바깥 호출 중 메일(Resend)만 시간 제한이 없어, 메일 서비스가 답하지 않으면
// 직원 초대·임시 비밀번호·예산 알림 요청이 함수 시간 제한(300초)까지 묶였다.
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => undefined) }));
vi.mock('@/lib/config', () => ({ APP_NAME: 'WORKON', MAIL_FROM: 'noreply@example.com', RESEND_API_KEY: 're_test' }));

import { MAIL_TIMEOUT_MS, sendTempPasswordEmail } from '@/lib/mailer';

describe('메일 시간 제한', () => {
  it('보낼 때 시간 제한 신호를 싣고, 끊기면 실패로 돌려준다', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('The operation was aborted due to timeout'))));
    }));
    const pending = sendTempPasswordEmail({ to: 'staff@agency.go.kr', fullName: '홍길동', tempPassword: 'x', loginUrl: 'https://w.example/login' });
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(MAIL_TIMEOUT_MS).toBeLessThanOrEqual(15_000);
    // 실제 시간 제한 대신 신호를 직접 끊어 본다
    (signal as AbortSignal & { dispatchEvent(e: Event): boolean }).dispatchEvent(new Event('abort'));
    expect(await pending).toMatchObject({ sent: false, reason: 'send_failed' });
    vi.unstubAllGlobals();
  });

  it('서버 코드의 바깥 호출(fetch)은 모두 시간 제한을 둔다 — 화면 코드·주입받는 길은 빼고', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = path.join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.ts$/.test(n)) files.push(p);
      }
    };
    walk('src/lib');
    walk('src/app/api');
    // 화면에서 도는 것(브라우저 — 서버 함수 시간을 묶지 않음)과 fetch를 주입받는 꼴(실제 호출 쪽에 시간 제한이 있음)
    const browser = /client\.ts$|use-branding\.ts$|request-json\.ts$|ok-json\.ts$|confirmed-post\.ts$/;
    const missing: string[] = [];
    for (const f of files) {
      if (browser.test(f)) continue;
      const lines = readFileSync(f, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (!/(^|[^\w.])fetch\(/.test(line) || /^\s*(\/\/|\*)/.test(line) || /fetch\(url: string|fetch: \(/.test(line)) return;
        const near = lines.slice(Math.max(0, i - 8), i + 13).join('\n');
        if (!/signal|timeout|Timeout/.test(near)) missing.push(`${f}:${i + 1}`);
      });
    }
    expect(missing).toEqual([]);
  });
});
