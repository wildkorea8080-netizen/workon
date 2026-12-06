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
import { cleanTaskTitle } from '@/components/work/TaskTitle';

/**
 * 작업 이름 바꾸기(2026-12-06) — 서버 PATCH는 제목을 받았지만 작업실에 단추가 없어, 오타를 고치려면 작업을 지우고 다시 만들어야 했다
 * (제목은 결과 파일 이름·표 제목에 들어간다).
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');

describe('작업 이름 바꾸기 — 화면', () => {
  it('작업실 머리가 TaskTitle로 그리고 제목 PATCH를 보낸다', () => {
    const bench = readFileSync(path.join(root, 'src/components/work/TaskWorkbench.tsx'), 'utf8');
    expect(bench).toContain('<TaskTitle');
    expect(bench).toContain('canEdit={task.access.edit}');
    const title = readFileSync(path.join(root, 'src/components/work/TaskTitle.tsx'), 'utf8');
    expect(title).toContain("json: { revision, title: next }");
    expect(title).toContain('isImeComposing(e)');
  });
  it('서버와 같은 다듬기', () => {
    expect(cleanTaskTitle('  3분기\n 실적   보고 ')).toBe('3분기 실적 보고');
    expect(cleanTaskTitle('   ')).toBe('');
  });
});

describe.skipIf(!url)('작업 이름 바꾸기 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let actor: WorkActor;
  let viewer: WorkActor;
  let viewerEmail: string;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-rename-'))),
      generator: { compose: async () => { throw new Error('부르지 않음'); } },
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date(),
    };
    const orgId = randomUUID(), deptId = randomUUID(), userId = randomUUID(), otherId = randomUUID();
    viewerEmail = `${otherId}@test.local`;
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3), ($4, $5, $3)', [userId, `${userId}@test.local`, deptId, otherId, viewerEmail]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    actor = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
    viewer = { userId: otherId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('고칠 수 있는 사람은 바꾸고, 바꾼 사실만 사건으로 남는다', async () => {
    const t = await svc.createTask(ctx, actor, { workflowKey: 'official-letter', title: '3분기 실적 제출 요청', form: { facts: '사실', recipients: ['기획팀장'] } });
    const updated = await svc.updateTaskMeta(ctx, actor, t.id, { revision: t.revision, title: '  3분기  실적 제출 안내 ' });
    expect(updated.title).toBe('3분기 실적 제출 안내');
    const ev = await pool.query("SELECT details FROM work_events WHERE task_id = $1 AND type = 'task.renamed'", [t.id]);
    expect(ev.rows).toHaveLength(1);
    expect(ev.rows[0].details).toEqual({});
    // 같은 제목으로 다시 저장해도 사건은 하나 그대로
    await svc.updateTaskMeta(ctx, actor, t.id, { revision: updated.revision, title: '3분기 실적 제출 안내' });
    const again = await pool.query("SELECT count(*)::int AS n FROM work_events WHERE task_id = $1 AND type = 'task.renamed'", [t.id]);
    expect(again.rows[0].n).toBe(1);
  });

  it('옛 revision·빈 제목·보기만 하는 사람은 거절', async () => {
    const t = await svc.createTask(ctx, actor, { workflowKey: 'official-letter', title: '원래 제목', form: { facts: '사실', recipients: ['기획팀장'] } });
    await expect(svc.updateTaskMeta(ctx, actor, t.id, { revision: t.revision, title: '   ' })).rejects.toMatchObject({ status: 400 });
    await expect(svc.updateTaskMeta(ctx, actor, t.id, { revision: t.revision - 1, title: '새 제목' })).rejects.toMatchObject({ status: 409 });
    await svc.setTaskMember(ctx, actor, t.id, { email: viewerEmail, role: 'viewer' });
    await expect(svc.updateTaskMeta(ctx, viewer, t.id, { revision: t.revision, title: '남이 바꾼 제목' })).rejects.toMatchObject({ status: 403 });
    const row = await pool.query('SELECT title FROM work_tasks WHERE id = $1', [t.id]);
    expect(row.rows[0].title).toBe('원래 제목');
  });
});
