// 2026-12-14 — critical 알림 메일이 메일 설정 실패로 한 시간마다 스스로 돌던 것.
// 보내는 도메인이 인증되지 않은 동안 알림 메일이 실패하면 mailer.ts가 그 실패를 critical로 남겼고, 그 기록이 한 시간 뒤 또 알림을 불러
// 또 실패했다(운영 critical 기록이 매시 한 건). 메일 설정 실패 기록으로는 알림 메일을 보내지 않는다 — 대시보드 띠에는 그대로 보인다
import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => {}) }));

import { MAIL_CONFIG_FAILURE_MESSAGE } from '@/lib/mailer';
import { runCriticalAlert, type CriticalAlertDeps } from '@/lib/critical-alert';

describe('메일 설정 실패 기록으로는 critical 알림 메일을 보내지 않는다', () => {
  it('메일 실패 기록 문구는 한 곳(mailer.ts)에', () => {
    const mailer = readFileSync('src/lib/mailer.ts', 'utf8');
    expect(mailer).toContain('message: config ? MAIL_CONFIG_FAILURE_MESSAGE');
    expect(MAIL_CONFIG_FAILURE_MESSAGE).toBe('메일을 보내지 못했습니다(메일 서비스 설정 — 보내는 주소·키 확인)');
  });

  it('알림이 셀 critical 기록에서 메일 설정 실패를 뺀다(대시보드 띠 쪽 셈은 그대로)', () => {
    const src = readFileSync('src/lib/critical-alert.ts', 'utf8');
    expect(src).toContain(".eq('level', 'critical').neq('message', MAIL_CONFIG_FAILURE_MESSAGE)");
  });

  it('뺀 뒤 남은 기록이 없으면 보내지 않고 차지하지도 않는다', async () => {
    const send = vi.fn(async () => ({ sent: false }));
    const claim = vi.fn(async () => true);
    const deps: CriticalAlertDeps = {
      readState: async () => ({ value: '2026-12-14T00:00:00Z', updatedAt: '2026-12-14T00:00:00Z' }),
      criticalSince: async () => ({ count: 0, messages: [], latestAt: null }),
      claim, superAdminEmails: async () => ['a@example.com'], send, log: async () => {},
    };
    expect(await runCriticalAlert(deps, Date.parse('2026-12-14T02:00:00Z'))).toEqual({ skipped: 'none' });
    expect(send).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
  });
});
