/**
 * 초대할 이메일이 이미 가입돼 있으면 만들기 전에 막기(2026-12-10).
 * 운영에서 찾음 — 새 기관 관리자 이메일이 이미 다른 기관의 관리자라, 초대받은 사람이 가입할 때에야 막히고
 * 초대 화면은 이메일을 고칠 수 없어 막다른 길이었다.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));

import {
  checkInviteEmail,
  inviteEmailTakenMessage,
  INVITE_EMAIL_UNKNOWN_MESSAGE,
  type InviteEmailDeps,
} from '@/lib/invite-email-check';
import { INVITE_EMAIL_TAKEN_MESSAGE, isAlreadyRegisteredAuthError } from '@/lib/auth-error-text';

function deps(o: Partial<InviteEmailDeps>): InviteEmailDeps {
  return {
    findUser: async () => null,
    findAuth: async () => null,
    ...o,
  };
}

describe('checkInviteEmail', () => {
  it('가입하지 않은 이메일이면 통과', async () => {
    expect(await checkInviteEmail('new@test.example', deps({}))).toEqual({ ok: true });
  });

  it('다른 기관에 가입된 이메일이면 409와 그 기관 이름', async () => {
    const r = await checkInviteEmail('a@b.kr', deps({ findUser: async () => ({ orgName: '해외농업자원개발협회' }) }));
    expect(r).toEqual({ ok: false, status: 409, message: inviteEmailTakenMessage('해외농업자원개발협회') });
    expect(r.ok ? '' : r.message).toContain("'해외농업자원개발협회' 기관에");
  });

  it('기관을 모르면 이름 없이', async () => {
    const r = await checkInviteEmail('a@b.kr', deps({ findUser: async () => ({ orgName: null }) }));
    expect(r.ok ? '' : r.message).toContain('다른 기관에');
  });

  it('users 행 없이 Auth 계정만 있어도 409(가입의 createUser가 막힌다)', async () => {
    const r = await checkInviteEmail('a@b.kr', deps({ findAuth: async () => 'auth-id' }));
    expect(r.ok ? 0 : r.status).toBe(409);
  });

  it('못 읽으면 503 — 만들지 않음', async () => {
    const thrown = await checkInviteEmail('a@b.kr', deps({ findUser: async () => { throw new Error('db'); } }));
    expect(thrown).toEqual({ ok: false, status: 503, message: INVITE_EMAIL_UNKNOWN_MESSAGE });
    const authUnknown = await checkInviteEmail('a@b.kr', deps({ findAuth: async () => undefined }));
    expect(authUnknown).toEqual({ ok: false, status: 503, message: INVITE_EMAIL_UNKNOWN_MESSAGE });
  });

  it('대소문자·앞뒤 공백은 같게', async () => {
    const seen: string[] = [];
    await checkInviteEmail('  DmDance@Naver.com ', deps({ findUser: async (e) => { seen.push(e); return null; } }));
    expect(seen).toEqual(['dmdance@naver.com']);
  });
});

describe('막는 자리', () => {
  const org = readFileSync('src/app/api/super/organizations/route.ts', 'utf8');
  const inv = readFileSync('src/app/api/super/organizations/[id]/invitations/route.ts', 'utf8');

  it('새 기관 등록은 기관을 만들기 전에 본다', () => {
    const post = org.slice(org.indexOf('export async function POST'));
    const check = post.indexOf('checkInviteEmail(adminEmail)');
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(post.indexOf(".from('organizations')"));
  });

  it('새 초대 링크 생성은 초대를 넣기 전에 본다', () => {
    const post = inv.slice(inv.indexOf('export async function POST'));
    const check = post.indexOf('checkInviteEmail(email)');
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(post.indexOf(".from('invitations')"));
  });

  it('users 조회는 ilike에서 _ 를 글자 그대로', () => {
    const src = readFileSync('src/lib/invite-email-check.ts', 'utf8');
    expect(src).toMatch(/ilike\('email', likeExact\(email\)\)/);
    expect(src).toContain(".is('deleted_at', null)");
  });
});

describe('초대 가입의 안내', () => {
  it('이미 가입된 Auth 오류를 알아본다', () => {
    expect(isAlreadyRegisteredAuthError({ message: 'A user with this email address has already been registered' })).toBe(true);
    expect(isAlreadyRegisteredAuthError({ message: 'Password should be at least 6 characters' })).toBe(false);
    expect(isAlreadyRegisteredAuthError(null)).toBe(false);
  });

  it('초대 가입 두 길이 막다른 "로그인 페이지를 이용하세요" 대신 다른 이메일을 청하라고', () => {
    const signup = readFileSync('src/app/api/signup/route.ts', 'utf8');
    expect(signup).toContain('isAlreadyRegisteredAuthError(authErr) ? INVITE_EMAIL_TAKEN_MESSAGE');
    const register = readFileSync('src/app/api/register/route.ts', 'utf8');
    expect(register).toContain('message: INVITE_EMAIL_TAKEN_MESSAGE');
    expect(INVITE_EMAIL_TAKEN_MESSAGE).toContain('다른 이메일로 다시 초대');
  });
});
