/**
 * 비밀번호를 바꾸고 곧바로 다시 로그인하면 옛 기억으로 묶이던 것(2026-12-10, 운영에서 찾음).
 * 한국식품산업협회 관리자: 06:23 임시 비밀번호 재발급 → 06:23 로그인 → 06:24:13 비밀번호 바꿈(로그아웃) →
 * 06:24:31·06:24:44 로그인은 성공했는데, 미들웨어의 30초 기억이 바꾸기 전 값(비밀번호를 바꿔야 함)이라 비밀번호 바꾸기 화면으로 되돌아갔다.
 */
import { describe, expect, it, vi } from 'vitest';
import { userSessionVerdict, type UserStatus } from '@/lib/middleware-db';

const SUB = '11111111-2222-3333-4444-555555555555';
const DEPT = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const T0 = Date.parse('2026-12-10T06:23:21Z');

describe('기억보다 나중에 로그인한 토큰은 다시 읽는다', () => {
  it('임시 비밀번호 기억이 남아 있어도 새 로그인은 지금 값으로', async () => {
    const cache = new Map();
    const before: UserStatus = { kind: 'active', role: 'ADMIN', departmentId: DEPT, passwordChangedAt: Date.parse('2026-12-10T06:23:14Z'), mustChangePassword: true };
    const after: UserStatus = { kind: 'active', role: 'ADMIN', departmentId: DEPT, passwordChangedAt: Date.parse('2026-12-10T06:24:13Z'), mustChangePassword: false };
    // 임시 비밀번호 로그인(06:23:21)의 요청이 06:24:05에 기억을 남김
    const tempToken = { sub: SUB, role: 'ADMIN', departmentId: DEPT, authAt: T0 };
    expect(await userSessionVerdict(cache, tempToken, async () => before, Date.parse('2026-12-10T06:24:05Z'))).toBe('must_change_password');
    // 06:24:31 새 비밀번호로 로그인 — 기억(06:24:05)이 30초 안이어도 로그인이 더 나중이라 다시 읽는다
    const read = vi.fn(async () => after);
    const newToken = { sub: SUB, role: 'ADMIN', departmentId: DEPT, authAt: Date.parse('2026-12-10T06:24:31Z') };
    expect(await userSessionVerdict(cache, newToken, read, Date.parse('2026-12-10T06:24:32Z'))).toBe('ok');
    expect(read).toHaveBeenCalledTimes(1);
    // 그 뒤 같은 토큰의 요청은 새 기억을 쓴다(다시 읽지 않음)
    expect(await userSessionVerdict(cache, newToken, read, Date.parse('2026-12-10T06:24:40Z'))).toBe('ok');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('옛 토큰(로그인이 기억보다 앞섬)은 30초 기억을 그대로 쓴다', async () => {
    const cache = new Map();
    const status: UserStatus = { kind: 'active', role: 'USER', departmentId: DEPT };
    const token = { sub: SUB, role: 'USER', departmentId: DEPT, authAt: T0 };
    const read = vi.fn(async () => status);
    await userSessionVerdict(cache, token, read, T0 + 1000);
    await userSessionVerdict(cache, token, read, T0 + 20_000);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('authAt이 없는 옛 토큰은 iat(초)로 같은 판정', async () => {
    const cache = new Map();
    const mustChange: UserStatus = { kind: 'active', role: 'USER', departmentId: DEPT, mustChangePassword: true };
    const ok: UserStatus = { kind: 'active', role: 'USER', departmentId: DEPT, mustChangePassword: false };
    await userSessionVerdict(cache, { sub: SUB, role: 'USER', departmentId: DEPT, iat: T0 / 1000 }, async () => mustChange, T0 + 1000);
    expect(await userSessionVerdict(cache, { sub: SUB, role: 'USER', departmentId: DEPT, iat: T0 / 1000 + 10 }, async () => ok, T0 + 11_000)).toBe('ok');
  });

  it('다시 읽기가 실패하면 예전처럼 10분 안의 기억을 쓴다', async () => {
    const cache = new Map();
    const status: UserStatus = { kind: 'active', role: 'USER', departmentId: DEPT };
    await userSessionVerdict(cache, { sub: SUB, role: 'USER', departmentId: DEPT, authAt: T0 }, async () => status, T0 + 1000);
    expect(await userSessionVerdict(cache, { sub: SUB, role: 'USER', departmentId: 'other', authAt: T0 + 5000 }, async () => ({ kind: 'error' }), T0 + 6000)).toBe('changed');
  });
});
