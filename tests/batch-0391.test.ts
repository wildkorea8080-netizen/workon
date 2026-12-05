// tests/batch-0391.test.ts
// 떠난 직원의 업무 작업(2026-12-05) — 작업을 만든 직원이 사용 중지·탈퇴하면 그 작업은 아무도 넘기거나 지울 수 없었다.
// 기관 전체 관리자가 내용을 열지 않고 같은 기관 동료에게 넘긴다.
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
import * as admin from '@/lib/work/admin';
import { API_ROUTES } from '@/lib/api-route-ids';
import { SECURITY_EVENT_LABELS } from '@/lib/security-event-text';

describe('라우트·화면', () => {
  it('목록·넘기기 라우트, 보안 로그, 화면은 기관 전체 관리자에게만', () => {
    expect(API_ROUTES).toEqual(expect.arrayContaining(['admin/work-orphans', 'admin/work-orphans/[id]']));
    const route = readFileSync('src/app/api/admin/work-orphans/[id]/route.ts', 'utf8');
    expect(route).toContain('admin.reassignOrphanTask(ctx, actor, params.id, { email: body.email, reason: body.reason })');
    expect(route).toContain("'work_task_reassigned'");
    expect(SECURITY_EVENT_LABELS).toHaveProperty('work_task_reassigned');
    expect(readFileSync('src/components/admin/WorkAdmin.tsx', 'utf8')).toContain('{canManage && !unread.templates && <WorkOrphans />}');
    expect(readFileSync('src/components/admin/WorkOrphans.tsx', 'utf8')).toContain('지금 불러오지 못했습니다');
  });
});

const url = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!url)('떠난 직원의 작업 넘기기(실제 Postgres)', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let leaver: WorkActor;
  let stayer: WorkActor;
  let wholeAdmin: WorkActor;
  let subAdmin: WorkActor;
  let nextEmail: string;
  let nextId: string;
  let nextDept: string;
  let orgId: string;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-orphan-'))),
      generator: mockGenerator,
      generatorMode: 'mock',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => undefined,
      now: () => new Date(),
    };
    orgId = randomUUID();
    const dept = randomUUID();
    nextDept = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상공공지원재단']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4), ($5, $6, $7, $4)', [dept, '기획팀', `d-${dept.slice(0, 8)}`, orgId, nextDept, '총무팀', `d-${nextDept.slice(0, 8)}`]);
    const [l, s, n, a] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    nextId = n;
    nextEmail = `next-${n.slice(0, 8)}@t.local`;
    await pool.query(
      `INSERT INTO users (id, email, full_name, department_id, role, is_active) VALUES
        ($1, $2, '퇴직자', $3, 'USER', true), ($4, $5, '남은 직원', $3, 'USER', true), ($6, $7, '후임', $8, 'USER', true), ($9, $10, '관리자', $3, 'ADMIN', true)`,
      [l, `${l}@t.local`, dept, s, `${s}@t.local`, n, nextEmail, nextDept, a, `${a}@t.local`],
    );
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    leaver = { userId: l, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
    stayer = { userId: s, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
    wholeAdmin = { userId: a, organizationId: orgId, departmentId: dept, isAdmin: true, managedDepartmentIds: [dept, nextDept], managesWholeOrganization: true };
    subAdmin = { ...wholeAdmin, managesWholeOrganization: false };
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('주인이 떠나면 목록에 나오고, 기관 전체 관리자가 사유와 함께 후임에게 넘긴다', async () => {
    const gone = await svc.createTask(ctx, leaver, { workflowKey: 'report', title: '퇴직자 보고서', form: { reportType: '진행 현황', period: '2026년 4분기' } });
    const kept = await svc.createTask(ctx, stayer, { workflowKey: 'report', title: '남은 직원 보고서', form: { reportType: '진행 현황', period: 'x' } });
    // 주인이 아직 쓰는 동안은 목록에 없고 넘길 수 없다
    expect((await admin.listOrphanTasks(ctx, wholeAdmin)).map((t) => t.id)).not.toContain(gone.id);
    await expect(admin.reassignOrphanTask(ctx, wholeAdmin, gone.id, { email: nextEmail, reason: '퇴직 — 후임 인계' })).rejects.toMatchObject({ status: 409 });
    // 탈퇴 처리처럼 사용 중지·탈퇴 도장
    await pool.query('UPDATE users SET is_active = false, deleted_at = now() WHERE id = $1', [leaver.userId]);
    const list = await admin.listOrphanTasks(ctx, wholeAdmin);
    expect(list.find((t) => t.id === gone.id)).toMatchObject({ title: '퇴직자 보고서', workflow: '보고서·사업계획', ownerName: '퇴직자', ownerWithdrawn: true });
    expect(list.map((t) => t.id)).not.toContain(kept.id);
    // 하위 부서 관리자·사유 짧음·모르는 이메일은 거절
    await expect(admin.listOrphanTasks(ctx, subAdmin)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(admin.reassignOrphanTask(ctx, subAdmin, gone.id, { email: nextEmail, reason: '퇴직 — 후임 인계' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(admin.reassignOrphanTask(ctx, wholeAdmin, gone.id, { email: nextEmail, reason: '퇴직' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(admin.reassignOrphanTask(ctx, wholeAdmin, gone.id, { email: 'nobody@t.local', reason: '퇴직 — 후임 인계' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    // 넘기기 — 후임이 주인(부서도), 관리자 본인은 여전히 못 연다
    expect(await admin.reassignOrphanTask(ctx, wholeAdmin, gone.id, { email: nextEmail, reason: '퇴직 — 후임 인계' })).toMatchObject({ reassigned: true, to: nextId });
    const row = (await pool.query('SELECT owner_id, department_id FROM work_tasks WHERE id = $1', [gone.id])).rows[0];
    expect(row).toMatchObject({ owner_id: nextId, department_id: nextDept });
    expect((await svc.getTaskDetail(ctx, { ...leaver, userId: nextId, departmentId: nextDept }, gone.id)).task).toMatchObject({ isOwner: true });
    await expect(svc.getTaskDetail(ctx, wholeAdmin, gone.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await admin.listOrphanTasks(ctx, wholeAdmin)).map((t) => t.id)).not.toContain(gone.id);
    const ev = await pool.query("SELECT actor_id, details FROM work_events WHERE task_id = $1 AND type = 'task.owner_reassigned'", [gone.id]);
    expect(ev.rows[0]).toMatchObject({ actor_id: wholeAdmin.userId, details: { from: leaver.userId, to: nextId, reason: '퇴직 — 후임 인계' } });
  });

  it('다른 기관 작업·없는 작업은 404', async () => {
    await expect(admin.reassignOrphanTask(ctx, wholeAdmin, randomUUID(), { email: nextEmail, reason: '퇴직 — 후임 인계' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(admin.reassignOrphanTask(ctx, wholeAdmin, 'abc', { email: nextEmail, reason: '퇴직 — 후임 인계' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
