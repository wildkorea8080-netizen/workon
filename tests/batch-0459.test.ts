// 기관 '규정 비서 전용'(0144, 2026-12-16) — 화면 보내기·관리자 메뉴·미들웨어 읽기·슈퍼관리자 스위치.
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import {
  REGULATION_ONLY_ADMIN_HOME, REGULATION_ONLY_ADMIN_HREFS, REGULATION_ONLY_STAFF_PAGE, regulationOnlyNav, regulationOnlyTarget,
} from '@/lib/regulation-only';
import { readDeptRegulationOnly, deptSsoOnly } from '@/lib/middleware-db';
import { ADMIN_NAV } from '@/components/admin/AdminNav';

describe('어디로 보내나', () => {
  it('관리자 — 직원 화면과 관리자 대시보드는 직원 바로 묻기로, 관리자 하위 화면·내 정보·API는 그대로', () => {
    for (const p of ['/', '/chat', '/chat/x', '/apps', '/apps/run', '/assistants', '/tasks', '/tasks/abc', '/files', '/templates', '/user', '/admin', '/admin/']) {
      expect(regulationOnlyTarget(p, 'ADMIN'), p).toBe(REGULATION_ONLY_ADMIN_HOME);
    }
    for (const p of ['/admin/staff-ask', '/admin/documents', '/admin/work', '/my/password', '/my/profile', '/staff', '/api/chat', '/login', '/chatter', '/link-only']) {
      expect(regulationOnlyTarget(p, 'ADMIN'), p).toBeNull();
    }
  });

  it('직원 — 직원 화면은 링크 안내로, 그 밖은 그대로', () => {
    for (const p of ['/', '/chat', '/apps/run', '/tasks/1']) expect(regulationOnlyTarget(p, 'USER'), p).toBe(REGULATION_ONLY_STAFF_PAGE);
    for (const p of ['/admin', '/my/password', '/link-only', '/api/agents', '/staff']) expect(regulationOnlyTarget(p, 'USER'), p).toBeNull();
  });

  it('보내는 곳에서 다시 보내지 않는다(돌고 돌지 않음)', () => {
    expect(regulationOnlyTarget(REGULATION_ONLY_ADMIN_HOME, 'ADMIN')).toBeNull();
    expect(regulationOnlyTarget(REGULATION_ONLY_STAFF_PAGE, 'USER')).toBeNull();
  });
});

describe('관리자 메뉴', () => {
  it('켜면 다섯, 끄면 그대로', () => {
    expect(regulationOnlyNav(ADMIN_NAV, false)).toHaveLength(ADMIN_NAV.length);
    const on = regulationOnlyNav(ADMIN_NAV, true).map((i) => i.href);
    expect(on.sort()).toEqual([...REGULATION_ONLY_ADMIN_HREFS].sort());
    // 남길 화면은 모두 실제 메뉴에 있다
    for (const href of REGULATION_ONLY_ADMIN_HREFS) expect(ADMIN_NAV.some((i) => i.href === href), href).toBe(true);
  });

  it('관리자 틀·사이드바가 켜짐을 읽어 메뉴를 거르고 로그아웃을 둔다', () => {
    const layout = readFileSync('src/app/admin/layout.tsx', 'utf8');
    expect(layout).toContain("regulation_only')");
    expect(layout).toContain('regulationOnly={regulationOnly}');
    const sidebar = readFileSync('src/components/admin/AdminSidebar.tsx', 'utf8');
    expect(sidebar).toContain('regulationOnlyNav(ADMIN_NAV, regulationOnly)');
    expect(sidebar).not.toContain('ADMIN_NAV.map');
    expect(sidebar).toContain('signOutEverywhere');
    expect(existsSync('src/app/link-only/page.tsx')).toBe(true);
  });
});

const DEPT = '11111111-1111-4111-8111-111111111111';
const ORG = '22222222-2222-4222-8222-222222222222';
const cfg = { url: 'https://db.example', key: 'k' };

function fakeFetch(orgRows: unknown, opts: { deptOk?: boolean; orgOk?: boolean; noOrg?: boolean } = {}) {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    if (url.includes('/departments?')) {
      return { ok: opts.deptOk !== false, json: async () => [{ organization_id: opts.noOrg ? null : ORG }] } as Response;
    }
    return { ok: opts.orgOk !== false, json: async () => orgRows } as Response;
  };
  return { f, calls };
}

describe('미들웨어 읽기', () => {
  it('부서 → 기관 → regulation_only', async () => {
    const on = fakeFetch([{ regulation_only: true }]);
    expect(await readDeptRegulationOnly(cfg as never, DEPT, on.f as never)).toBe(true);
    expect(on.calls[1]).toBe(`https://db.example/rest/v1/organizations?id=eq.${ORG}&select=regulation_only`);
    expect(await readDeptRegulationOnly(cfg as never, DEPT, fakeFetch([{ regulation_only: false }]).f as never)).toBe(false);
    expect(await readDeptRegulationOnly(cfg as never, DEPT, fakeFetch([]).f as never)).toBe(false);
    expect(await readDeptRegulationOnly(cfg as never, DEPT, fakeFetch([], { noOrg: true }).f as never)).toBe(false);
  });

  it('못 읽으면 error, 부서 꼴이 틀리면 부르지 않고 false', async () => {
    expect(await readDeptRegulationOnly(cfg as never, DEPT, fakeFetch([], { orgOk: false }).f as never)).toBe('error');
    expect(await readDeptRegulationOnly(cfg as never, DEPT, fakeFetch([], { deptOk: false }).f as never)).toBe('error');
    expect(await readDeptRegulationOnly(null, DEPT, fakeFetch([]).f as never)).toBe('error');
    const bad = fakeFetch([{ regulation_only: true }]);
    expect(await readDeptRegulationOnly(cfg as never, 'x', bad.f as never)).toBe(false);
    expect(bad.calls).toHaveLength(0);
  });

  it('기억 — 못 읽으면 마지막 값, 처음부터 못 읽으면 끈 것으로', async () => {
    const cache = new Map<string, { on: boolean; at: number }>();
    expect(await deptSsoOnly(cache, DEPT, async () => 'error', 0)).toBe(false);
    expect(await deptSsoOnly(cache, DEPT, async () => true, 1000)).toBe(true);
    expect(await deptSsoOnly(cache, DEPT, async () => 'error', 40_000)).toBe(true);
  });

  it('미들웨어가 켜짐을 볼 때만 화면을 보낸다(API는 보내지 않음)', () => {
    const src = readFileSync('src/middleware.ts', 'utf8');
    expect(src).toContain('regulationOnlyTarget(pathname');
    expect(src).toContain('readDeptRegulationOnly(restConfig(), id, dbFetch)');
    expect(src).toMatch(/roTarget && roTarget !== pathname\s*\n\s*&& await deptSsoOnly\(regulationOnlyCache/);
    // 접속 허용 IP 판정 뒤에 둔다(막힌 주소면 화면을 보내기보다 막는 것이 먼저)
    expect(src.indexOf('regulationOnlyTarget(pathname')).toBeGreaterThan(src.indexOf('!isIpAllowed(ip, allowed)'));
  });
});

describe('슈퍼관리자 스위치·마이그레이션', () => {
  it('PATCH는 참·거짓만 받고 바꾼 전후를 기록에 싣는다', () => {
    const src = readFileSync('src/app/api/super/organizations/[id]/route.ts', 'utf8');
    expect(src).toContain("typeof regulation_only !== 'boolean'");
    expect(src).toContain('updateData.regulation_only = regulation_only');
    expect(src).toMatch(/\.select\('[^']*monthly_token_limit, regulation_only[^']*'\)/); // 0146이 칸을 하나 더 읽는다
    const page = readFileSync('src/app/super/organizations/[id]/page.tsx', 'utf8');
    expect(page).toContain('JSON.stringify({ regulation_only: !on })');
  });

  it('0144는 추가만·기본 꺼짐', () => {
    const sql = readFileSync('supabase/migrations/0144_regulation_only.sql', 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS regulation_only boolean NOT NULL DEFAULT false');
    expect(sql).not.toMatch(/DROP|DELETE|UPDATE /i);
  });
});
