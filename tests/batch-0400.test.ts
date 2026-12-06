import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import type { WorkContext } from '@/lib/work/context';
import type { WorkActor } from '@/lib/work/types';
import * as svc from '@/lib/work/services';

/**
 * 내 작업함 제목 찾기(2026-12-06) — 작업이 쌓이면 상태 거르기와 '더 보기'로만 찾아야 했다.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');

describe('내 작업함 제목 찾기 — 화면·라우트', () => {
  it('찾기 칸이 q로 묻고 라우트가 서비스로 넘긴다', () => {
    const page = readFileSync(path.join(root, 'src/app/tasks/page.tsx'), 'utf8');
    expect(page).toContain("q.set('q', query)");
    expect(page).toContain('[status, query, dueSoon]');
    const route = readFileSync(path.join(root, 'src/app/api/work/tasks/route.ts'), 'utf8');
    expect(route).toContain("q: sp.get('q')");
  });
});

describe.skipIf(!url)('내 작업함 제목 찾기 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let actor: WorkActor;
  let colleague: WorkActor;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-q-'))),
      generator: { compose: async () => { throw new Error('부르지 않음'); } },
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(),
    };
    const orgId = randomUUID(), deptId = randomUUID(), userId = randomUUID(), otherId = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3), ($4, $5, $3)', [userId, `${userId}@test.local`, deptId, otherId, `${otherId}@test.local`]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    actor = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
    colleague = { userId: otherId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
    const make = (a: WorkActor, title: string) => svc.createTask(ctx, a, { workflowKey: 'official-letter', title, form: { facts: '사실', recipients: ['기획팀장'] } });
    await make(actor, '3분기 실적 제출 요청');
    await make(actor, '4분기 집행 계획');
    await make(actor, '진행률 100%_확정 보고');
    await make(colleague, '3분기 실적 동료 작업');
  });
  afterAll(async () => {
    await pool?.end();
  });

  const titles = async (q: string | null, a = actor) => (await svc.listTasks(ctx, a, { q })).items.map((t) => t.title).sort();

  it('제목에 든 글로 찾고, 남의 작업은 나오지 않는다', async () => {
    expect(await titles('3분기')).toEqual(['3분기 실적 제출 요청']);
    expect(await titles('  집행   계획 ')).toEqual(['4분기 집행 계획']);
    expect(await titles(null)).toHaveLength(3);
    expect(await titles('')).toHaveLength(3);
  });
  it('%·_는 글자 그대로 찾는다', async () => {
    expect(await titles('%')).toEqual(['진행률 100%_확정 보고']);
    expect(await titles('_')).toEqual(['진행률 100%_확정 보고']);
    expect(await titles('없는 제목')).toEqual([]);
  });
});
