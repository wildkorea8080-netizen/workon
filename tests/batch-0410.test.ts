/**
 * 슈퍼관리자 기관 상세 '사용자' 탭에서 비밀번호 재발급·로그인 잠금 풀기(2026-12-10).
 * 운영에서 사용자가 겪음 — 기관 관리자가 비밀번호를 바꾼 뒤 로그인하지 못했는데, 재발급·잠금 풀기는 '계정 관리' 화면에만 있어 찾지 못했다.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';

const page = readFileSync('src/app/super/organizations/[id]/page.tsx', 'utf8');
const route = readFileSync('src/app/api/super/organizations/[id]/users/route.ts', 'utf8');
const tab = page.slice(page.indexOf('function UsersTab'), page.indexOf('function UsersTab') + 9000);

describe('기관 상세 사용자 목록 API', () => {
  it('계정 관리와 같은 셈으로 잠김을 싣는다', () => {
    expect(route).toContain("accountLocks(lockReadDeps(), 'user'");
    expect(route).toContain('sign_in_locked_until: locks.get(u.email) ?? null');
  });
  it('사용 중지 여부를 싣는다(사용 중지 계정은 재발급 불가)', () => {
    expect(route).toMatch(/select\('id, email, full_name, role, position, department_id, created_at, updated_at, is_super_admin, is_active'/);
  });
});

describe('사용자 탭 단추', () => {
  it('계정 관리와 같은 API를 부른다', () => {
    expect(tab).toContain('/api/super/accounts/users/${id}/password-reset');
    expect(tab).toContain('/api/super/accounts/users/${id}/sign-in-lock');
  });
  it('재발급은 확인 창 없이 두 번 눌러 확인', () => {
    expect(tab).not.toMatch(/\bconfirm\(/);
    expect(tab).toContain("if (armedReset !== id) { setArmedReset(id); return; }");
    expect(tab).toContain('한 번 더 눌러 재발급');
  });
  it('슈퍼관리자 계정에는 단추가 없고, 사용 중지 계정은 재발급을 막는다', () => {
    expect(tab).toContain('u.is_super_admin ?');
    expect(tab).toContain('disabled={u.is_active === false || busyId !== null}');
  });
  it('잠긴 계정에만 잠금 풀기', () => {
    expect(tab).toMatch(/\{u\.sign_in_locked_until && \(/);
  });
  it('임시 비밀번호는 한 번만 보이고 실패는 서버 안내로 알린다', () => {
    expect(tab).toContain('이 안내를 닫으면 다시 볼 수 없습니다');
    expect(tab).toContain("serverErrorText(r.body, '임시 비밀번호를 재발급하지 못했습니다");
    expect(tab).toContain("serverErrorText(r.body, '로그인 잠금을 풀지 못했습니다.')");
  });
  it('부모가 알림을 넘긴다', () => {
    expect(page).toContain('<UsersTab     orgId={id} onToast={showToast} />');
  });
});
