// tests/batch-0387.test.ts
// 업무 작업 지우기(2026-12-05) — 업무 작업을 지울 길이 없어, 잘못 만들었거나 개인정보가 든 자료를 올린 작업도 직원이 지울 수 없었다
// (운영 점검용 작업도 남아 있음). 만든 사람만·처리 중이 아닐 때만 지우고, 판·원자료·결과물·실행 행과 저장소 원본을 함께 지운다.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { existsSync, mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import { mockGenerator } from '@/lib/work/generation/compose';
import type { WorkContext } from '@/lib/work/context';
import type { WorkActor } from '@/lib/work/types';
import * as svc from '@/lib/work/services';
import { copyBytesToSource } from '@/lib/work/sources';

describe('라우트·화면', () => {
  const route = readFileSync('src/app/api/work/tasks/[id]/route.ts', 'utf8');
  const page = readFileSync('src/components/work/TaskWorkbench.tsx', 'utf8');
  it('DELETE는 서비스의 지우기로(권한은 서비스가 다시 본다)', () => {
    expect(route).toMatch(/export async function DELETE[\s\S]*svc\.deleteTask\(ctx, actor, params\.id\)/);
  });
  it('화면은 만든 사람에게만, 두 번 눌러 확인, 처리 중엔 막음', () => {
    expect(page).toContain('task.isOwner &&');
    expect(page).toContain("if (!confirmDelete) return setConfirmDelete(true);");
    expect(page).toMatch(/disabled=\{busy \|\| deleteFlight\.running !== null\}/);
    expect(page).toContain("{ method: 'DELETE' }");
  });
});

const url = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!url)('작업 지우기(실제 Postgres)', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let owner: WorkActor;
  let member: WorkActor;
  let orgId: string;
  const root = mkdtempSync(path.join(tmpdir(), 'workon-del-'));

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(root),
      generator: mockGenerator,
      generatorMode: 'mock',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => undefined,
      now: () => new Date(),
    };
    orgId = randomUUID();
    const deptId = randomUUID();
    const [o, m] = [randomUUID(), randomUUID()];
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상공공지원재단']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query("INSERT INTO users (id, email, department_id, role) VALUES ($1, $2, $3, 'USER'), ($4, $5, $3, 'USER')", [o, `${o}@t.local`, deptId, m, `${m}@t.local`]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    owner = { userId: o, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
    member = { userId: m, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  async function newTask() {
    const task = await svc.createTask(ctx, owner, { workflowKey: 'report', title: '지울 보고서', form: { reportType: '진행 현황', period: '2026년 4분기' } });
    const src = await copyBytesToSource(ctx, task, owner.userId, {
      fileName: '근거자료.txt', bytes: Buffer.from('사업비 120,000천원 집행', 'utf8'), mimeType: 'text/plain', purpose: 'reference', origin: { type: 'test' },
    });
    return { task, src };
  }

  it('만든 사람이 지우면 행·원자료 원본이 사라지고 기관 단위 사건이 남는다', async () => {
    const { task, src } = await newTask();
    expect(existsSync(path.join(root, src.storage_path))).toBe(true);
    expect(await svc.deleteTask(ctx, owner, task.id)).toEqual({ deleted: true, filesRemoved: true });
    expect((await pool.query('SELECT count(*)::int AS n FROM work_tasks WHERE id = $1', [task.id])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM work_sources WHERE task_id = $1', [task.id])).rows[0].n).toBe(0);
    expect(existsSync(path.join(root, src.storage_path))).toBe(false);
    const ev = await pool.query("SELECT task_id, details FROM work_events WHERE organization_id = $1 AND type = 'task.deleted'", [orgId]);
    expect(ev.rows.at(-1)).toMatchObject({ task_id: null, details: { task_id: task.id, workflow: 'report', sources: 1, files_removed: true } });
    expect(JSON.stringify(ev.rows.at(-1).details)).not.toContain('지울 보고서');
    await expect(svc.getTaskDetail(ctx, owner, task.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('함께 작업하는 사람·다른 직원은 못 지운다(남은 그대로)', async () => {
    const { task } = await newTask();
    await expect(svc.deleteTask(ctx, member, task.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await ctx.store.addMember(task.id, orgId, member.userId, 'editor', owner.userId);
    await expect(svc.deleteTask(ctx, member, task.id)).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    expect((await pool.query('SELECT count(*)::int AS n FROM work_tasks WHERE id = $1', [task.id])).rows[0].n).toBe(1);
  });

  it('처리 중이거나 기다리는 실행이 있으면 409 — 지우지 않음', async () => {
    const { task } = await newTask();
    await ctx.store.setTaskStatus(task.id, orgId, 'processing');
    await expect(svc.deleteTask(ctx, owner, task.id)).rejects.toMatchObject({ status: 409 });
    await ctx.store.setTaskStatus(task.id, orgId, 'ready');
    await pool.query(
      "INSERT INTO work_runs (task_id, organization_id, operation, status, idempotency_key, payload_hash, requested_by) VALUES ($1, $2, 'generate', 'queued', $3, repeat('a', 64), $4)",
      [task.id, orgId, `k-${randomUUID()}`, owner.userId],
    );
    await expect(svc.deleteTask(ctx, owner, task.id)).rejects.toMatchObject({ status: 409 });
    expect((await pool.query('SELECT count(*)::int AS n FROM work_tasks WHERE id = $1', [task.id])).rows[0].n).toBe(1);
  });

  it('원본을 못 지워도 작업은 지워지고 사건에 남긴다', async () => {
    const { task } = await newTask();
    const broken: WorkContext = { ...ctx, files: { ...ctx.files, remove: async () => { throw new Error('저장소 장애'); } } };
    expect(await svc.deleteTask(broken, owner, task.id)).toEqual({ deleted: true, filesRemoved: false });
    const ev = await pool.query("SELECT details FROM work_events WHERE organization_id = $1 AND type = 'task.deleted' ORDER BY id DESC LIMIT 1", [orgId]);
    expect(ev.rows[0].details.files_removed).toBe(false);
  });
});
