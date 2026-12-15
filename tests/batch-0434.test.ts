import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { describe, expect, it, vi } from 'vitest';

/**
 * 2026-12-14 — 감사 기록·이용통계 CSV의 파일 이름 기간이 하루 앞으로 찍혔다.
 * 시작일은 한국 00:00(= 전날 15:00 UTC)인데 `toISOString().slice(0, 10)`으로 잘라
 * 12-01부터 고른 감사 CSV가 '사용내역_사용_2026-11-30_…'으로 내려받혔다(오전 9시 전에 받으면 끝 날도).
 * 감사 자료는 기관 밖으로 제출되므로 파일 이름의 기간도 한국 날짜(`kstDay`)로 적는다.
 */

vi.mock('@/lib/auth', () => ({
  getServerAuthSession: async () => ({ user: { id: 'admin1', role: 'ADMIN', departmentId: 'd1' } }),
  isAdminSession: () => true,
}));
vi.mock('@/lib/department-scope', () => ({ getManagedDepartmentIds: async () => ['d1'] }));
vi.mock('@/lib/filter', () => ({ logSecurityEvent: vi.fn() }));
vi.mock('@/lib/paged-select', () => ({
  pagedRows: async () => ({
    data: [{ id: 'u1', full_name: '김직원', email: 'a@x', department_id: 'd1', departments: { name: '총무과' } }],
    error: null, truncated: false, total: 1,
  }),
}));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: {
    from: () => {
      const b: Record<string, unknown> = {};
      for (const n of ['select', 'eq', 'in', 'is', 'not', 'lt', 'lte', 'gte', 'order', 'range', 'limit']) b[n] = () => b;
      b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null, count: 0 }).then(ok, bad);
      return b;
    },
  },
}));

import { GET } from '@/app/api/admin/audit-logs/route';

describe('감사 CSV 파일 이름의 기간', () => {
  it('고른 시작일·끝 날이 그대로(한국 날짜)', async () => {
    const res = await GET(new Request('http://x/api/admin/audit-logs?format=csv&from=2026-12-01&to=2026-12-31') as never);
    expect(res.status).toBe(200);
    const cd = decodeURIComponent(res.headers.get('content-disposition') ?? '');
    expect(cd).toContain('사용내역_사용_2026-12-01_2026-12-31.csv');
  });
});

describe('API 라우트가 날짜를 UTC로 잘라 쓰지 않는다', () => {
  // stats/usage는 9시간을 더한 뒤 자른다(한국 날짜) — 그 밖에는 kstDay를 쓴다
  const allowed = new Set([join('src', 'app', 'api', 'stats', 'usage', 'route.ts')]);
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts')) files.push(p);
    }
  };
  walk(join('src', 'app', 'api'));
  it('from/to.toISOString().slice(0, 10) 없음', () => {
    const bad = files.filter((f) => !allowed.has(f) && /\b(from|to)\.toISOString\(\)\.slice\(0, 10\)/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('두 CSV 라우트가 kstDay로 기간을 적음', () => {
    for (const f of ['audit-logs', 'usage-summary']) {
      expect(readFileSync(join('src', 'app', 'api', 'admin', f, 'route.ts'), 'utf8')).toContain('${kstDay(from)}_${kstDay(to)}');
    }
  });
});
