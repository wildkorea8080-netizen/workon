import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import { confirmSource, createSourceUpload } from '@/lib/work/sources';
import type { WorkContext } from '@/lib/work/context';
import type { FieldGenerator, ComposeInput } from '@/lib/work/generation/compose';
import type { WorkActor, WorkTaskRow } from '@/lib/work/types';
import * as svc from '@/lib/work/services';

/**
 * 원자료 지우기(2026-12-06) — 잘못 올린 원자료를 지울 길이 없어 다음 초안 만들기마다 들어갔다.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const key = () => `k-${randomUUID()}`;
const root = path.resolve(__dirname, '..');

class FakeGenerator implements FieldGenerator {
  async compose(input: ComposeInput) {
    const values: Record<string, { value: string; evidenceIds: string[] }> = {};
    for (const f of input.fields.filter((x) => input.targetIds.includes(x.id))) values[f.id] = { value: `${f.label} 값`, evidenceIds: [] };
    return { values, missing: [], usage: { model: 'claude-sonnet-4-6', input_tokens: 10, output_tokens: 5 }, mode: 'llm' as const };
  }
}

describe('원자료 지우기 — 화면·라우트', () => {
  it('라우트는 DELETE만, 작업실은 두 번 눌러 지운다', () => {
    const route = readFileSync(path.join(root, 'src/app/api/work/tasks/[id]/sources/[sourceId]/route.ts'), 'utf8');
    expect(route).toContain('export async function DELETE');
    expect(route).toContain('svc.deleteSource(');
    const bench = readFileSync(path.join(root, 'src/components/work/TaskWorkbench.tsx'), 'utf8');
    expect(bench).toContain('정말 지우기');
    expect(bench).toMatch(/sources\/\$\{id\}`, \{ method: 'DELETE' \}/);
  });
});

describe.skipIf(!url)('원자료 지우기 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let actor: WorkActor;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-src-'))),
      generator: new FakeGenerator(),
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(),
    };
    const orgId = randomUUID(), deptId = randomUUID(), userId = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3)', [userId, `${userId}@test.local`, deptId]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    actor = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  async function addText(task: WorkTaskRow, name: string, text: string) {
    const bytes = Buffer.from(text, 'utf8');
    const up = await createSourceUpload(ctx, task, actor.userId, { fileName: name, size: bytes.length, purpose: 'reference' });
    await ctx.files.put(up.path, bytes, 'text/plain');
    const s = await confirmSource(ctx, task, up.sourceId);
    await svc.refreshReadiness(ctx, (await ctx.store.getTask(task.id, actor.organizationId))!);
    return s;
  }

  async function summaryTask() {
    return svc.createTask(ctx, actor, { workflowKey: 'document-summary', title: '자료 요약', form: { summaryStyle: '핵심 요약' } });
  }

  it('지우면 행·원본·읽은 내용이 사라지고, 남은 원자료가 없으면 만들 준비가 풀린다', async () => {
    const task = await summaryTask();
    const a = await addText(task, '맞는 자료.txt', '주차장은 매일 운영합니다.');
    const b = await addText(task, '잘못 올린 자료.txt', '다른 부서 자료 — 개인 연락처 010-0000-0000');
    expect((await ctx.store.getTask(task.id, actor.organizationId))!.status).toBe('ready');
    const rowB = (await ctx.store.getSource(b.id, actor.organizationId))!;
    expect(await svc.deleteSource(ctx, actor, task.id, b.id)).toEqual({ deleted: true, filesRemoved: true });
    expect((await ctx.store.listSources(task.id, actor.organizationId)).map((s) => s.id)).toEqual([a.id]);
    expect(await ctx.files.get(rowB.storage_path)).toBeNull();
    if (rowB.extract_path) expect(await ctx.files.get(rowB.extract_path)).toBeNull();
    const ev = await pool.query(`SELECT details FROM work_events WHERE task_id = $1 AND type = 'source.deleted'`, [task.id]);
    expect(ev.rows[0].details).toMatchObject({ source_id: b.id, files_removed: true });
    expect(JSON.stringify(ev.rows[0].details)).not.toContain('잘못 올린');
    await svc.deleteSource(ctx, actor, task.id, a.id);
    expect((await ctx.store.getTask(task.id, actor.organizationId))!.status).toBe('draft');
  });

  it('처리 중에는 지우지 않는다(409)', async () => {
    const task = await summaryTask();
    const a = await addText(task, '자료.txt', '주차장은 매일 운영합니다.');
    await svc.requestGenerate(ctx, actor, task.id, { baseVersion: 0, idempotencyKey: key() });
    await expect(svc.deleteSource(ctx, actor, task.id, a.id)).rejects.toMatchObject({ status: 409 });
    expect(await ctx.store.getSource(a.id, actor.organizationId)).not.toBeNull();
  });

  it('남의 작업·다른 작업의 원자료는 404', async () => {
    const t1 = await summaryTask();
    const t2 = await summaryTask();
    const s2 = await addText(t2, '자료.txt', '내용');
    await expect(svc.deleteSource(ctx, actor, t1.id, s2.id)).rejects.toMatchObject({ status: 404 });
    await expect(svc.deleteSource(ctx, actor, t1.id, 'not-a-uuid')).rejects.toMatchObject({ status: 404 });
    const other: WorkActor = { ...actor, userId: randomUUID() };
    await expect(svc.deleteSource(ctx, other, t2.id, s2.id)).rejects.toMatchObject({ status: 404 });
    expect(await ctx.store.getSource(s2.id, actor.organizationId)).not.toBeNull();
  });
});
