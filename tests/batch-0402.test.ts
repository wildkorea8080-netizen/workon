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
import { guardRun, processRun } from '@/lib/work/runs/executor';

/**
 * 실행 중 취소·권한 철회(2026-12-06 — A23).
 * 취소 요청은 실행을 시작할 때만 봐서 '지금 단계가 끝나면 멈춥니다'라고 알려도 남은 단계를 끝까지 돌았고,
 * 실행을 요청한 사람이 사용 중지되거나 구성원에서 빠져도 그 요청으로 모델을 부르고 판을 저장했다.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');

describe('실행 가드 — 코드', () => {
  it('새 단계를 시작하기 전마다 guardRun을 부른다', () => {
    const src = readFileSync(path.join(root, 'src/lib/work/runs/executor.ts'), 'utf8');
    expect(src).toMatch(/if \(done\?\.status === 'succeeded' && done\.output\) return done\.output as T;\r?\n\s+await guardRun\(ctx, run\);/);
  });
});

describe.skipIf(!url)('실행 가드 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let owner: WorkActor;
  let mateId: string;
  let mateEmail: string;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-guard-'))),
      generator: { compose: async () => { throw new Error('부르지 않음'); } },
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(),
    };
    const orgId = randomUUID(), deptId = randomUUID(), userId = randomUUID();
    mateId = randomUUID();
    mateEmail = `${mateId}@test.local`;
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3), ($4, $5, $3)', [userId, `${userId}@test.local`, deptId, mateId, mateEmail]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    owner = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  const newTask = () => svc.createTask(ctx, owner, { workflowKey: 'official-letter', title: '가드 시험', form: { facts: '사실', recipients: ['기획팀장'] } });
  const enqueue = async (taskId: string, requestedBy: string) =>
    (await ctx.store.enqueueRun({ taskId, organizationId: owner.organizationId, operation: 'package', idempotencyKey: `guard-${randomUUID()}`, payload: { versionId: randomUUID() }, payloadHash: 'a'.repeat(64), baseVersion: 0, inputVersionId: null, requestedBy })).run;

  it('주인·함께 고치는 사람의 요청은 통과, 보기만·빠진 사람은 멈춘다', async () => {
    const t = await newTask();
    await expect(guardRun(ctx, await enqueue(t.id, owner.userId))).resolves.toBeUndefined();
    await svc.setTaskMember(ctx, owner, t.id, { email: mateEmail, role: 'editor' });
    const run = await enqueue(t.id, mateId);
    await expect(guardRun(ctx, run)).resolves.toBeUndefined();
    await svc.setTaskMember(ctx, owner, t.id, { email: mateEmail, role: 'viewer' });
    await expect(guardRun(ctx, run)).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    await svc.removeTaskMember(ctx, owner, t.id, mateId);
    await expect(guardRun(ctx, run)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('취소 요청이 오면 멈춘다', async () => {
    const t = await newTask();
    const run = await enqueue(t.id, owner.userId);
    await pool.query('UPDATE work_runs SET cancel_requested_at = now() WHERE id = $1', [run.id]);
    await expect(guardRun(ctx, run)).rejects.toMatchObject({ code: 'CANCELED' });
  });

  it('요청한 사람이 사용 중지되면 실행이 다시 시도 없이 실패하고 작업이 처리 중에서 풀린다', async () => {
    const otherId = randomUUID();
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3)', [otherId, `${otherId}@test.local`, owner.departmentId]);
    const other: WorkActor = { ...owner, userId: otherId };
    const t = await svc.createTask(ctx, other, { workflowKey: 'official-letter', title: '퇴직 시험', form: { facts: '사실', recipients: ['기획팀장'] } });
    const run = await enqueue(t.id, otherId);
    await pool.query('UPDATE users SET is_active = false WHERE id = $1', [otherId]);
    const [claimed] = await ctx.store.claimRuns('guard-worker', 120, 1, run.id);
    expect(claimed?.id).toBe(run.id);
    const out = await processRun(ctx, claimed, 'guard-worker');
    expect(out.finish).toBe('failed');
    expect(out.error).toMatchObject({ code: 'FORBIDDEN', retryable: false });
    const row = await pool.query('SELECT status FROM work_tasks WHERE id = $1', [t.id]);
    expect(row.rows[0].status).not.toBe('processing');
  });
});
