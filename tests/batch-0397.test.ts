import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import type { WorkContext } from '@/lib/work/context';
import type { FieldGenerator, ComposeInput } from '@/lib/work/generation/compose';
import type { WorkStore } from '@/lib/work/store/types';
import type { WorkActor } from '@/lib/work/types';
import * as svc from '@/lib/work/services';
import { runWorker } from '@/lib/work/runs/worker';

/**
 * 결과 파일만 다시 만들기(2026-12-06) — 직접 수정 뒤의 파일 만들기(package)는 요청 번호가 판마다 하나라 끝내 실패하면
 * 같은 판의 파일을 다시 걸 길이 없었고 실패도 화면에 보이지 않았다(지금 판에 파일이 없어 내려받기·검토 완료가 막힘).
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const key = () => `k-${randomUUID()}`;
const root = path.resolve(__dirname, '..');

class FakeGenerator implements FieldGenerator {
  async compose(input: ComposeInput) {
    const values: Record<string, { value: string; evidenceIds: string[] }> = {};
    for (const f of input.fields.filter((x) => input.targetIds.includes(x.id))) {
      values[f.id] = { value: f.type === 'paragraph' ? `1. ${f.label} 내용입니다.\n2. 예산 1,234,000원 집행` : `${f.label} 값`, evidenceIds: [] };
    }
    return { values, missing: [], usage: { model: 'claude-sonnet-4-6', input_tokens: 10, output_tokens: 5 }, mode: 'llm' as const };
  }
}

describe('결과 파일만 다시 만들기 — 화면·라우트', () => {
  const bench = readFileSync(path.join(root, 'src/components/work/TaskWorkbench.tsx'), 'utf8');
  const route = readFileSync(path.join(root, 'src/app/api/work/tasks/[id]/runs/route.ts'), 'utf8');
  it('작업실이 빠진 파일을 알리고 파일만 다시 만들기를 건다', () => {
    expect(bench).toContain('파일만 다시 만들기');
    expect(bench).toMatch(/operation: 'package', baseVersion: detail\.version\.version/);
    expect(bench).toContain('filesFlight.run(');
  });
  it('실행 라우트가 package를 받아 retryFiles로 보낸다', () => {
    expect(route).toContain("body.operation !== 'package'");
    expect(route).toContain('svc.retryFiles(');
  });
});

describe.skipIf(!url)('결과 파일만 다시 만들기 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let store: WorkStore;
  let ctx: WorkContext;
  let actor: WorkActor;
  let orgId: string;
  const filesRoot = mkdtempSync(path.join(tmpdir(), 'workon-files-'));

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 5 });
    store = createPgWorkStore(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });
  beforeEach(async () => {
    ctx = {
      store,
      files: createLocalWorkFiles(filesRoot),
      generator: new FakeGenerator(),
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(),
    };
    orgId = randomUUID();
    const deptId = randomUUID();
    const userId = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '부서', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3)', [userId, `${userId}@test.local`, deptId]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    actor = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
  });

  async function generated() {
    const task = await svc.createTask(ctx, actor, { workflowKey: 'official-letter', title: '실적 제출 요청', form: { facts: '3분기 실적 제출을 요청함.', recipients: ['기획팀장'], attachments: [] } });
    const r = await svc.requestGenerate(ctx, actor, task.id, { baseVersion: 0, idempotencyKey: key() });
    expect((await runWorker(ctx, { workerId: 'w', runId: r.run.id }))[0].finish).toBe('succeeded');
    return task;
  }

  it('파일이 다 있으면 아무것도 걸지 않는다', async () => {
    const task = await generated();
    const d = await svc.getTaskDetail(ctx, actor, task.id);
    expect(d.filesMissing).toEqual([]);
    expect(await svc.retryFiles(ctx, actor, task.id, { baseVersion: 1, idempotencyKey: key() })).toEqual({ run: null, unchanged: true });
  });

  it('직접 수정 뒤 파일 만들기가 끝내 실패하면 화면에 보이고, 파일만 다시 만들면 그 판의 파일이 생긴다', async () => {
    const task = await generated();
    const d1 = await svc.getTaskDetail(ctx, actor, task.id);
    const body = d1.version!.fields.find((f) => f.label === '본문')!;
    const saved = await svc.saveDocument(ctx, actor, task.id, { baseVersion: 1, patches: [{ fieldId: body.id, operation: 'set_value', value: '고친 본문' }] });
    // 파일 만들기가 시도를 다 쓰고 실패한 상태
    await pool.query(`UPDATE work_runs SET status = 'failed', finished_at = now(), error = '{"code":"STORAGE_FAILED","safeMessage":"파일을 저장하지 못했습니다.","retryable":true}'::jsonb WHERE id = $1`, [saved.run!.id]);
    // 같은 판의 옛 요청 번호는 그 실패한 실행을 돌려줄 뿐이다
    const d2 = await svc.getTaskDetail(ctx, actor, task.id);
    expect(d2.version?.version).toBe(2);
    expect(d2.currentArtifacts).toHaveLength(0);
    expect(d2.filesMissing!.length).toBe(1);
    expect(d2.run).toMatchObject({ id: saved.run!.id, operation: 'package', status: 'failed' });
    expect((await svc.completionGate(ctx, (await store.getTask(task.id, orgId))!)).artifactReady).toBe(false);

    // 기준 판이 다르면 거절
    await expect(svc.retryFiles(ctx, actor, task.id, { baseVersion: 1, idempotencyKey: key() })).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    const k = key();
    const retry = await svc.retryFiles(ctx, actor, task.id, { baseVersion: 2, idempotencyKey: k });
    expect(retry.run).toMatchObject({ operation: 'package', status: 'queued' });
    // 같은 요청 번호는 같은 실행(연속 클릭)
    expect((await svc.retryFiles(ctx, actor, task.id, { baseVersion: 2, idempotencyKey: k })).run?.id).toBe(retry.run!.id);
    // 다른 번호라도 처리 중이면 409
    await expect(svc.retryFiles(ctx, actor, task.id, { baseVersion: 2, idempotencyKey: key() })).rejects.toMatchObject({ status: 409 });
    // 처리 중에는 빠진 파일 안내를 내지 않는다
    expect((await svc.getTaskDetail(ctx, actor, task.id)).filesMissing).toEqual([]);

    expect((await runWorker(ctx, { workerId: 'w2', runId: retry.run!.id }))[0].finish).toBe('succeeded');
    const d3 = await svc.getTaskDetail(ctx, actor, task.id);
    expect(d3.filesMissing).toEqual([]);
    expect(d3.currentArtifacts).toHaveLength(1);
    expect((await svc.completionGate(ctx, (await store.getTask(task.id, orgId))!)).artifactReady).toBe(true);
    const ev = await pool.query(`SELECT details FROM work_events WHERE task_id = $1 AND type = 'run.package.retried'`, [task.id]);
    expect(ev.rows).toHaveLength(1);
  });

  it('처음 만든 판의 파일만 다시 만들 때는 그 실행의 확인 사항(AI 숫자 대조)을 지우지 않는다', async () => {
    const task = await generated();
    const before = await svc.getTaskDetail(ctx, actor, task.id);
    expect(before.review.some((i) => i.code === 'UNVERIFIED_NUMBER')).toBe(true);
    // 초안 만들기가 판을 저장한 뒤 파일 단계에서 끝내 실패한 상태
    await pool.query('DELETE FROM work_artifacts WHERE document_version_id = $1', [before.version!.id]);
    expect((await svc.getTaskDetail(ctx, actor, task.id)).filesMissing!.length).toBe(1);
    const retry = await svc.retryFiles(ctx, actor, task.id, { baseVersion: 1, idempotencyKey: key() });
    expect((await runWorker(ctx, { workerId: 'w3', runId: retry.run!.id }))[0].finish).toBe('succeeded');
    const after = await svc.getTaskDetail(ctx, actor, task.id);
    expect(after.currentArtifacts).toHaveLength(1);
    expect(after.review.map((i) => i.code).sort()).toEqual(before.review.map((i) => i.code).sort());
  });

  it('보기만 하는 사람·남의 작업은 걸 수 없다', async () => {
    const task = await generated();
    const other: WorkActor = { ...actor, userId: randomUUID() };
    await expect(svc.retryFiles(ctx, other, task.id, { baseVersion: 1, idempotencyKey: key() })).rejects.toMatchObject({ status: 404 });
  });
});
