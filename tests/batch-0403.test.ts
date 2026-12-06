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
import { cleanDueDate, dueDateText, daysUntilDue, dueLabel, dueSoonUntil } from '@/lib/work/due-date';
import { attentionItems } from '@/lib/my-attention-spec';

/**
 * 작업 기한·보관(2026-12-06) — 기한 칸(due_date)은 있었지만 정하거나 보는 화면이 없었고,
 * 보관 상태(archived)는 값만 있고 쓰는 길이 없어 끝난 작업이 내 작업함 '전체'에 계속 쌓였다.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');

describe('기한 규칙', () => {
  it('cleanDueDate — 안 바꿈·지움·있는 날만', () => {
    expect(cleanDueDate(undefined)).toBeUndefined();
    expect(cleanDueDate(null)).toBeNull();
    expect(cleanDueDate('')).toBeNull();
    expect(cleanDueDate('2026-12-10')).toBe('2026-12-10');
    expect(cleanDueDate('2026-02-30')).toBe('invalid');
    expect(cleanDueDate('0002-12-10')).toBe('invalid');
    expect(cleanDueDate('2026-12-10T00:00')).toBe('invalid');
    expect(cleanDueDate(20261210)).toBe('invalid');
  });
  it('저장된 기한 글로', () => {
    expect(dueDateText('2026-12-10')).toBe('2026-12-10');
    expect(dueDateText(new Date(2026, 11, 10))).toBe('2026-12-10');
    expect(dueDateText(null)).toBeNull();
  });
  it('남은 날·표시', () => {
    expect(daysUntilDue('2026-12-08', '2026-12-06')).toBe(2);
    expect(daysUntilDue('2026-12-05', '2026-12-06')).toBe(-1);
    expect(dueLabel('2026-12-06', 'ready', '2026-12-06')).toEqual({ text: '2026-12-06 · 오늘까지', tone: 'soon' });
    expect(dueLabel('2026-12-08', 'ready', '2026-12-06')).toEqual({ text: '2026-12-08 · D-2', tone: 'soon' });
    expect(dueLabel('2026-12-20', 'ready', '2026-12-06')).toEqual({ text: '2026-12-20 · D-14', tone: 'neutral' });
    expect(dueLabel('2026-12-03', 'needs_review', '2026-12-06')).toEqual({ text: '2026-12-03 · 3일 지남', tone: 'late' });
    expect(dueLabel('2026-12-03', 'completed', '2026-12-06')).toEqual({ text: '2026-12-03', tone: 'neutral' });
    expect(dueSoonUntil('2026-12-30')).toBe('2027-01-01');
  });
  it('확인할 일 — 하나면 그 작업, 여럿이면 기한 임박 목록', () => {
    const base = { approvalsByAgent: [], pausedSchedules: 0, officialRequests: 0 };
    const id = randomUUID();
    expect(attentionItems({ ...base, dueTaskIds: [id] })).toEqual([{ key: 'due_tasks', count: 1, label: '기한이 다가온 업무 작업', href: `/tasks/${id}` }]);
    expect(attentionItems({ ...base, dueTaskIds: [id, randomUUID()] })[0].href).toBe('/tasks?due=soon');
  });
  it('화면 — 새 작업·작업실·목록·내 작업함', () => {
    const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
    expect(read('src/app/tasks/new/page.tsx')).toContain('dueDate: dueDate || undefined');
    expect(read('src/components/work/TaskWorkbench.tsx')).toContain('<TaskDueDate');
    expect(read('src/components/work/TaskWorkbench.tsx')).toContain("json: { archived: task.status !== 'archived' }");
    expect(read('src/components/work/WorkHome.tsx')).toContain('<DueCell due={t.dueDate} status={t.status} />');
    const page = read('src/app/tasks/page.tsx');
    expect(page).toContain("'archived'];");
    expect(page).toContain("q.set('due', 'soon')");
  });
});

describe.skipIf(!url)('기한·보관 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let owner: WorkActor;
  let mate: WorkActor;
  let mateEmail: string;
  const today = '2026-12-06';

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-due-'))),
      generator: { compose: async () => { throw new Error('부르지 않음'); } },
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(`${today}T03:00:00Z`),
    };
    const orgId = randomUUID(), deptId = randomUUID(), userId = randomUUID(), mateId = randomUUID();
    mateEmail = `${mateId}@test.local`;
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3), ($4, $5, $3)', [userId, `${userId}@test.local`, deptId, mateId, mateEmail]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    owner = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
    mate = { ...owner, userId: mateId };
  });
  afterAll(async () => {
    await pool?.end();
  });

  const make = (title: string, dueDate?: unknown) => svc.createTask(ctx, owner, { workflowKey: 'official-letter', title, dueDate, form: { facts: '사실', recipients: ['기획팀장'] } });

  it('기한을 정하고·바꾸고·지우며, 없는 날은 거절', async () => {
    const t = await make('기한 시험', '2026-12-10');
    const due = async () => (await svc.getTaskDetail(ctx, owner, t.id)).task.dueDate;
    expect(await due()).toBe('2026-12-10');
    await expect(make('틀린 기한', '2026-02-30')).rejects.toMatchObject({ status: 400 });
    const a = await svc.updateTaskMeta(ctx, owner, t.id, { revision: t.revision, dueDate: '2026-12-07' });
    expect(await due()).toBe('2026-12-07');
    await expect(svc.updateTaskMeta(ctx, owner, t.id, { revision: a.revision, dueDate: '2026-13-01' })).rejects.toMatchObject({ status: 400 });
    const b = await svc.updateTaskMeta(ctx, owner, t.id, { revision: a.revision, dueDate: null });
    expect(b.due_date).toBeNull();
    expect(await due()).toBeNull();
  });

  it('기한 임박 목록 — 끝나지 않은 작업 중 이틀 안이거나 지난 것', async () => {
    const soon = await make('임박-오늘모레', '2026-12-08');
    const late = await make('임박-지남', '2026-12-01');
    await make('임박-먼', '2026-12-20');
    await make('임박-없음');
    const done = await make('임박-완료', '2026-12-06');
    await pool.query("UPDATE work_tasks SET status = 'completed' WHERE id = $1", [done.id]);
    const r = await svc.listTasks(ctx, owner, { dueSoon: true, limit: 50 });
    const ids = r.items.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining([soon.id, late.id]));
    expect(r.items.every((t) => t.title.startsWith('임박-오늘모레') || t.title.startsWith('임박-지남') || !t.title.startsWith('임박'))).toBe(true);
    expect(ids).not.toContain(done.id);
  });

  it('보관 — 만든 사람만, 전체에서 빠지고 보관함에 나오며, 고치기는 409, 풀면 상태를 다시 정한다', async () => {
    const t = await make('보관 시험');
    await svc.setTaskMember(ctx, owner, t.id, { email: mateEmail, role: 'editor' });
    await expect(svc.archiveTask(ctx, mate, t.id, { archived: true })).rejects.toMatchObject({ status: 403 });
    await expect(svc.archiveTask(ctx, owner, t.id, { archived: 'yes' })).rejects.toMatchObject({ status: 400 });
    const r = await svc.archiveTask(ctx, owner, t.id, { archived: true });
    expect(r.status).toBe('archived');
    const row = await pool.query('SELECT status, archived_at FROM work_tasks WHERE id = $1', [t.id]);
    expect(row.rows[0].archived_at).not.toBeNull();
    expect((await svc.listTasks(ctx, owner, { limit: 50 })).items.map((x) => x.id)).not.toContain(t.id);
    expect((await svc.listTasks(ctx, owner, { status: ['archived'], limit: 50 })).items.map((x) => x.id)).toContain(t.id);
    const fresh = await ctx.store.getTask(t.id, owner.organizationId);
    await expect(svc.updateTaskMeta(ctx, mate, t.id, { revision: fresh!.revision, title: '보관 중 고침' })).rejects.toMatchObject({ status: 409 });
    // 읽기는 된다
    expect((await svc.getTaskDetail(ctx, mate, t.id)).task.status).toBe('archived');
    const back = await svc.archiveTask(ctx, owner, t.id, { archived: false });
    expect(['draft', 'ready']).toContain(back.status);
    const ev = await pool.query("SELECT type FROM work_events WHERE task_id = $1 AND type LIKE 'task.%archived' ORDER BY created_at", [t.id]);
    expect(ev.rows.map((e) => e.type)).toEqual(['task.archived', 'task.unarchived']);
  });

  it('처리 중이거나 기다리는 실행이 있으면 보관하지 않는다', async () => {
    const t = await make('실행 중 보관');
    await ctx.store.enqueueRun({ taskId: t.id, organizationId: owner.organizationId, operation: 'package', idempotencyKey: `arch-${randomUUID()}`, payload: {}, payloadHash: 'a'.repeat(64), baseVersion: 0, inputVersionId: null, requestedBy: owner.userId });
    await expect(svc.archiveTask(ctx, owner, t.id, { archived: true })).rejects.toMatchObject({ status: 409 });
  });
});
