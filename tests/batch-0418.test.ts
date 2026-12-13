// tests/batch-0418.test.ts
// /my 화면(내 정보·내 사용현황·비밀번호 바꾸기)은 업무 틀(WorkShell) 밖이라 로그인 없이 열면 로그인으로 가지 않고
// '불러오지 못했습니다. 새로 고쳐 주세요'만 보였다(2026-12-12 운영에서 찾음). 미들웨어가 로그인으로 보낸다.
import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const token = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
vi.mock('next-auth/jwt', () => ({ getToken: async () => token.value }));

async function run(path: string) {
  const { middleware } = await import('@/middleware');
  return middleware(new NextRequest(`https://workon.test${path}`));
}

describe('/my 화면은 로그인이 있어야 연다', () => {
  it('로그인 없이 열면 로그인 화면으로 보낸다', async () => {
    token.value = null;
    for (const p of ['/my/profile', '/my/stats', '/my/password', '/my']) {
      const res = await run(p);
      expect(res.status, p).toBe(307);
      const to = new URL(res.headers.get('location') ?? '');
      expect(to.pathname, p).toBe('/login');
      expect(to.searchParams.get('error'), p).toBe('unauthenticated');
    }
  });

  it('/my로 시작하지만 다른 주소(/mypage 같은)는 건드리지 않는다', () => {
    const re = /^\/(user|my)(\/|$)/;
    expect(re.test('/mypage')).toBe(false);
    expect(re.test('/my-x')).toBe(false);
    expect(re.test('/my/profile')).toBe(true);
    expect(re.test('/user')).toBe(true);
  });

  it('미들웨어 원본이 같은 규칙을 쓴다', async () => {
    const { readFileSync } = await import('fs');
    const src = readFileSync('src/middleware.ts', 'utf8');
    expect(src).toContain('/^\\/(user|my)(\\/|$)/.test(pathname)');
  });
});
