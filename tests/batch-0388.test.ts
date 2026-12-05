// tests/batch-0388.test.ts
// 업무 작업 함께 작업하기(2026-12-05) — 구성원 역할(보기만·함께 고치기·검토)과 권한 판정은 처음부터 있었지만 사람을 더하는 길이 없어,
// 주무관이 만든 초안을 팀장이 열어 검토할 수 없었다. 만든 사람만 같은 기관 직원을 이메일로 더하고 뺀다.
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
  const route = readFileSync('src/app/api/work/tasks/[id]/members/route.ts', 'utf8');
  it('보기·더하기·빼기 모두 서비스로(권한은 서비스가 다시 본다)', () => {
    expect(route).toContain('svc.listTaskMembers(ctx, actor, params.id)');
    expect(route).toContain('svc.setTaskMember(ctx, actor, params.id, { email: body.email, role: body.role })');
    expect(route).toContain("svc.removeTaskMember(ctx, actor, params.id, request.nextUrl.searchParams.get('user') ?? '')");
    expect(API_ROUTES).toContain('work/tasks/[id]/members');
  });
  it('작업실에 함께 작업 칸, 못 읽음을 없음으로 보이지 않음', () => {
    expect(readFileSync('src/components/work/TaskWorkbench.tsx', 'utf8')).toContain('<TaskMembers taskId={taskId} />');
    expect(readFileSync('src/components/work/TaskMembers.tsx', 'utf8')).toContain('지금 불러오지 못했습니다');
  });
});

const url = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!url)('함께 작업(실제 Postgres)', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let owner: WorkActor;
  let lead: WorkActor;
  let outsider: WorkActor;
  let orgId: string;
  let leadEmail: string;
  let otherOrgEmail: string;
  let inactiveEmail: string;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-mem-'))),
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
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2), ($3, $4)', [orgId, '가상공공지원재단', otherOrg, '다른재단']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4), ($5, $2, $6, $7)', [dept, '기획팀', `d-${dept.slice(0, 8)}`, orgId, otherDept, `d-${otherDept.slice(0, 8)}`, otherOrg]);
    const [o, l, x, y, z] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    leadEmail = `lead-${l.slice(0, 8)}@t.local`;
    otherOrgEmail = `other-${y.slice(0, 8)}@t.local`;
    inactiveEmail = `off-${z.slice(0, 8)}@t.local`;
    await pool.query(
      `INSERT INTO users (id, email, full_name, department_id, role, is_active) VALUES
        ($1, $2, '주무관', $3, 'USER', true), ($4, $5, '팀장', $3, 'USER', true), ($6, $7, '옆자리', $3, 'USER', true),
        ($8, $9, '다른 기관', $10, 'USER', true), ($11, $12, '퇴직자', $3, 'USER', false)`,
      [o, `${o}@t.local`, dept, l, leadEmail, x, `${x}@t.local`, y, otherOrgEmail, otherDept, z, inactiveEmail],
    );
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    owner = { userId: o, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
    lead = { userId: l, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
    outsider = { userId: x, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('만든 사람이 팀장을 검토로 더하면 팀장이 열고 검토 권한을 받는다', async () => {
    const task = await svc.createTask(ctx, owner, { workflowKey: 'report', title: '공유 보고서', form: { reportType: '진행 현황', period: '2026년 4분기' } });
    await expect(svc.getTaskDetail(ctx, lead, task.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const added = await svc.setTaskMember(ctx, owner, task.id, { email: `  ${leadEmail.toUpperCase()} `, role: 'reviewer' });
    expect(added.members.map((m) => [m.name, m.role])).toEqual([['주무관', 'owner'], ['팀장', 'reviewer']]);
    const d = await svc.getTaskDetail(ctx, lead, task.id);
    expect(d.task).toMatchObject({ isOwner: false, role: 'reviewer', access: { edit: false, review: true, download: true } });
    expect((await svc.listTasks(ctx, lead, {})).items.map((t) => t.id)).toContain(task.id);
    // 구성원은 목록을 보지만 사람을 정하지 못하고, 작업을 지우지도 못한다
    expect(await svc.listTaskMembers(ctx, lead, task.id)).toMatchObject({ canManage: false });
    await expect(svc.setTaskMember(ctx, lead, task.id, { email: `${outsider.userId}@t.local`, role: 'viewer' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(svc.deleteTask(ctx, lead, task.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // 역할 바꾸기·빼기, 사건 기록
    await svc.setTaskMember(ctx, owner, task.id, { email: leadEmail, role: 'editor' });
    expect((await svc.getTaskDetail(ctx, lead, task.id)).task.access).toMatchObject({ edit: true, review: false });
    await svc.removeTaskMember(ctx, owner, task.id, lead.userId);
    await expect(svc.getTaskDetail(ctx, lead, task.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const ev = await pool.query("SELECT type, details FROM work_events WHERE task_id = $1 AND type LIKE 'member.%' ORDER BY id", [task.id]);
    expect(ev.rows.map((r) => r.type)).toEqual(['member.added', 'member.role_changed', 'member.removed']);
    expect(JSON.stringify(ev.rows)).not.toContain(leadEmail);
  });

  it('다른 기관·사용 중지·없는 이메일·본인·틀린 역할은 거절, 없는 구성원 빼기는 404', async () => {
    const task = await svc.createTask(ctx, owner, { workflowKey: 'report', title: '거절 확인', form: { reportType: '진행 현황', period: 'x' } });
    for (const email of [otherOrgEmail, inactiveEmail, 'nobody@t.local', `${owner.userId}@t.local`, 'not-an-email']) {
      await expect(svc.setTaskMember(ctx, owner, task.id, { email, role: 'viewer' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    }
    await expect(svc.setTaskMember(ctx, owner, task.id, { email: leadEmail, role: 'owner' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(svc.removeTaskMember(ctx, owner, task.id, lead.userId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await svc.listTaskMembers(ctx, owner, task.id)).members).toHaveLength(1);
  });
});
