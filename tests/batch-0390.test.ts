// tests/batch-0390.test.ts
// 업무 작업 넘기기(2026-12-05) — 인사이동·퇴직 때 진행 중인 업무 작업의 주인을 넘길 길이 없어, 떠난 직원의 작업은
// 아무도 지우거나 사람을 정할 수 없는 채 남았다. 만든 사람이 같은 기관 동료에게 넘기고, 넘긴 사람은 '보기만'으로 남는다.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import { mockGenerator } from '@/lib/work/generation/compose';
import type { WorkContext } from '@/lib/work/context';
import type { WorkActor } from '@/lib/work/types';
import * as svc from '@/lib/work/services';
import { API_ROUTES } from '@/lib/api-route-ids';

describe('라우트·화면', () => {
  it('넘기기는 서비스로, 화면은 만든 사람에게만·두 번 눌러 확인', () => {
    const route = readFileSync('src/app/api/work/tasks/[id]/owner/route.ts', 'utf8');
    expect(route).toContain('svc.transferTask(ctx, actor, params.id, { email: body.email })');
    expect(API_ROUTES).toContain('work/tasks/[id]/owner');
    const ui = readFileSync('src/components/work/TaskMembers.tsx', 'utf8');
    expect(ui).toContain('{data.canManage && (');
    expect(ui).toContain('if (!confirmHand) return setConfirmHand(true);');
  });
});

const url = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!url)('작업 넘기기(실제 Postgres)', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let owner: WorkActor;
  let next: WorkActor;
  let orgId: string;
  let ownerEmail: string;
  let nextEmail: string;
  let nextDept: string;
  let otherOrgEmail: string;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-hand-'))),
      generator: mockGenerator,
      generatorMode: 'mock',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => undefined,
      now: () => new Date(),
    };
    orgId = randomUUID();
    const otherOrg = randomUUID();
    const [dept, otherDept] = [randomUUID(), randomUUID()];
    nextDept = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2), ($3, $4)', [orgId, '가상공공지원재단', otherOrg, '다른재단']);
    await pool.query(
      'INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4), ($5, $6, $7, $4), ($8, $2, $9, $10)',
      [dept, '기획팀', `d-${dept.slice(0, 8)}`, orgId, nextDept, '총무팀', `d-${nextDept.slice(0, 8)}`, otherDept, `d-${otherDept.slice(0, 8)}`, otherOrg],
    );
    const [o, n, y] = [randomUUID(), randomUUID(), randomUUID()];
    ownerEmail = `own-${o.slice(0, 8)}@t.local`;
    nextEmail = `next-${n.slice(0, 8)}@t.local`;
    otherOrgEmail = `other-${y.slice(0, 8)}@t.local`;
    await pool.query(
      `INSERT INTO users (id, email, full_name, department_id, role, is_active) VALUES
        ($1, $2, '떠나는 주무관', $3, 'USER', true), ($4, $5, '받는 주무관', $6, 'USER', true), ($7, $8, '다른 기관', $9, 'USER', true)`,
      [o, ownerEmail, dept, n, nextEmail, nextDept, y, otherOrgEmail, otherDept],
    );
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    owner = { userId: o, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
    next = { userId: n, organizationId: orgId, departmentId: nextDept, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('넘기면 받는 사람이 주인(부서도), 넘긴 사람은 보기만으로 남고 사건이 남는다', async () => {
    const task = await svc.createTask(ctx, owner, { workflowKey: 'report', title: '넘길 보고서', form: { reportType: '진행 현황', period: '2026년 4분기' } });
    // 받는 사람이 이미 함께 고치던 사람이어도 구성원 줄은 빠지고 주인이 된다
    await svc.setTaskMember(ctx, owner, task.id, { email: nextEmail, role: 'editor' });
    expect(await svc.transferTask(ctx, owner, task.id, { email: ` ${nextEmail.toUpperCase()} ` })).toEqual({ transferred: true });
    const row = (await pool.query('SELECT owner_id, department_id, revision FROM work_tasks WHERE id = $1', [task.id])).rows[0];
    expect(row).toMatchObject({ owner_id: next.userId, department_id: nextDept, revision: task.revision + 1 });
    expect((await svc.getTaskDetail(ctx, next, task.id)).task).toMatchObject({ isOwner: true });
    expect((await svc.getTaskDetail(ctx, owner, task.id)).task).toMatchObject({ isOwner: false, role: 'viewer', access: { edit: false, download: true } });
    expect((await svc.listTaskMembers(ctx, next, task.id)).members.map((m) => [m.name, m.role])).toEqual([['받는 주무관', 'owner'], ['떠나는 주무관', 'viewer']]);
    // 넘긴 사람은 더 넘기거나 지우지 못한다
    await expect(svc.transferTask(ctx, owner, task.id, { email: ownerEmail })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(svc.deleteTask(ctx, owner, task.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const ev = await pool.query("SELECT details FROM work_events WHERE task_id = $1 AND type = 'task.owner_changed'", [task.id]);
    expect(ev.rows[0].details).toMatchObject({ from: owner.userId, to: next.userId, to_department: nextDept });
    // 다시 돌려받으면 받은 사람의 보기만 줄은 빠진다
    await svc.transferTask(ctx, next, task.id, { email: ownerEmail });
    expect((await svc.listTaskMembers(ctx, owner, task.id)).members.map((m) => [m.name, m.role])).toEqual([['떠나는 주무관', 'owner'], ['받는 주무관', 'viewer']]);
  });

  it('다른 기관·없는 이메일·본인은 거절, 보관된 작업은 못 넘김', async () => {
    const task = await svc.createTask(ctx, owner, { workflowKey: 'report', title: '거절 확인', form: { reportType: '진행 현황', period: 'x' } });
    for (const email of [otherOrgEmail, 'nobody@t.local', ownerEmail, 'not-an-email']) {
      await expect(svc.transferTask(ctx, owner, task.id, { email })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    }
    expect((await svc.listTaskMembers(ctx, owner, task.id)).members).toHaveLength(1);
    await ctx.store.setTaskStatus(task.id, orgId, 'archived', { archived_at: new Date().toISOString() });
    await expect(svc.transferTask(ctx, owner, task.id, { email: nextEmail })).rejects.toMatchObject({ status: 409 });
    expect((await pool.query('SELECT owner_id FROM work_tasks WHERE id = $1', [task.id])).rows[0].owner_id).toBe(owner.userId);
  });
});
