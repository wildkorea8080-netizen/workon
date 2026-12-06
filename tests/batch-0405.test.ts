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
import * as admin from '@/lib/work/admin';
import { failedRunCodeCounts } from '@/components/admin/WorkFailedRuns';
import { API_ROUTES } from '@/lib/api-route-ids';

/**
 * 관리자 '최근 실패한 업무 실행'(2026-12-06) — 업무 현황의 실패 수만으로는 여러 직원에게 한꺼번에 생긴 장애를 알아보기 어려웠다.
 * 관리 범위만, 작업 제목·원문 없이.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');

describe('실패 실행 — 화면·라우트', () => {
  it('코드별로 많은 순', () => {
    const r = (code: string | null) => ({ id: randomUUID(), finishedAt: '', workflow: '', operation: '', code, message: null, department: null, requester: null });
    expect(failedRunCodeCounts([r('LLM_UNAVAILABLE'), r('USAGE_LIMIT'), r('LLM_UNAVAILABLE'), r(null)])).toEqual([
      { code: 'LLM_UNAVAILABLE', count: 2 }, { code: 'USAGE_LIMIT', count: 1 }, { code: '알 수 없음', count: 1 },
    ]);
  });
  it('업무 관리 화면에 붙고, 라우트는 관리자만·목록에 있음', () => {
    expect(readFileSync(path.join(root, 'src/components/admin/WorkAdmin.tsx'), 'utf8')).toContain('<WorkFailedRuns />');
    const route = readFileSync(path.join(root, 'src/app/api/admin/work-failed-runs/route.ts'), 'utf8');
    expect(route).toContain('isAdminSession(session)');
    expect(API_ROUTES).toContain('admin/work-failed-runs');
  });
});

describe.skipIf(!url)('실패 실행 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let deptA: string, deptB: string, orgId: string;
  let staffA: WorkActor, staffB: WorkActor;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-failed-'))),
      generator: { compose: async () => { throw new Error('부르지 않음'); } },
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(),
    };
    orgId = randomUUID(); deptA = randomUUID(); deptB = randomUUID();
    const a = randomUUID(), b = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $5), ($4, $6, $7, $5)', [deptA, '기획팀', `a-${deptA.slice(0, 8)}`, deptB, orgId, '총무팀', `b-${deptB.slice(0, 8)}`]);
    await pool.query("INSERT INTO users (id, email, department_id, full_name) VALUES ($1, $2, $3, '김기획'), ($4, $5, $6, '이총무')", [a, `${a}@test.local`, deptA, b, `${b}@test.local`, deptB]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    staffA = { userId: a, organizationId: orgId, departmentId: deptA, isAdmin: false, managedDepartmentIds: [] };
    staffB = { userId: b, organizationId: orgId, departmentId: deptB, isAdmin: false, managedDepartmentIds: [] };
    for (const [who, code] of [[staffA, 'LLM_UNAVAILABLE'], [staffB, 'USAGE_LIMIT']] as const) {
      const t = await svc.createTask(ctx, who, { workflowKey: 'official-letter', title: '비밀 제목 — 관리자에게 보이면 안 됨', form: { facts: '사실', recipients: ['기획팀장'] } });
      const { run } = await ctx.store.enqueueRun({ taskId: t.id, organizationId: orgId, operation: 'generate', idempotencyKey: `fail-${randomUUID()}`, payload: {}, payloadHash: 'a'.repeat(64), baseVersion: 0, inputVersionId: null, requestedBy: who.userId });
      await pool.query("UPDATE work_runs SET status = 'failed', finished_at = now(), error = $2::jsonb WHERE id = $1", [run.id, JSON.stringify({ code, safeMessage: '안전한 문구', retryable: false })]);
    }
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('기관 전체 관리자는 둘, 하위 부서 관리자는 자기 범위만, 직원은 403', async () => {
    const whole: WorkActor = { ...staffA, isAdmin: true, managedDepartmentIds: [deptA, deptB], managesWholeOrganization: true };
    const all = await admin.listFailedRuns(ctx, whole);
    expect(all.map((r) => r.code).sort()).toEqual(['LLM_UNAVAILABLE', 'USAGE_LIMIT']);
    expect(all[0]).toMatchObject({ workflow: expect.any(String), operation: '초안 만들기', message: '안전한 문구' });
    expect(JSON.stringify(all)).not.toContain('비밀 제목');
    expect(all.map((r) => r.department).sort()).toEqual(['기획팀', '총무팀']);
    const sub: WorkActor = { ...staffB, isAdmin: true, managedDepartmentIds: [deptB], managesWholeOrganization: false };
    const mine = await admin.listFailedRuns(ctx, sub);
    expect(mine.map((r) => [r.code, r.requester])).toEqual([['USAGE_LIMIT', '이총무']]);
    await expect(admin.listFailedRuns(ctx, staffA)).rejects.toMatchObject({ status: 403 });
  });
});
