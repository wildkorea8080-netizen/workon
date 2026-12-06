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
import type { WorkActor, WorkRunRow, WorkTaskRow } from '@/lib/work/types';
import * as svc from '@/lib/work/services';
import { estimateWorkRunKrw, processRun, workReservationMessage } from '@/lib/work/runs/executor';

/**
 * 업무 실행의 사용량 예약(2026-12-06 — A26). 업무 실행은 시작할 때 한도가 남았는지만 봐서, 거의 동시에 시작한 실행들이
 * 같은 여유를 함께 써 월 한도를 넘길 수 있었다(입력형 앱 실행은 0122부터 예약했다).
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');

describe('예약 — 코드·문구', () => {
  it('운영 의존성이 앱 실행과 같은 예약 함수를 쓰고, 한도 확인에 자기 예약을 뺀다', () => {
    const server = readFileSync(path.join(root, 'src/lib/work/server.ts'), 'utf8');
    expect(server).toContain('reserveRunUsage(defaultReservationIo(), { departmentId, userId, amountKrw })');
    expect(server).toContain('checkTokenLimit(departmentId, userId, opts ?? {})');
  });
  it('거절 문구', () => {
    expect(workReservationMessage({ scope: 'department', amountKrw: 650, leftKrw: 200, reservedKrw: 0 })).toBe(
      '이 업무 실행은 많으면 약 650원이 들 수 있는데 부서의 이번 달 남은 한도가 200원이라 도중에 멈추지 않도록 시작하지 않았습니다. 관리자에게 한도 조정을 요청하세요.',
    );
    expect(workReservationMessage({ scope: 'user', amountKrw: 650, leftKrw: 200, reservedKrw: 500 })).toContain('실행 중인 다른 작업이 끝난 뒤 다시 시도하거나');
  });
});

describe.skipIf(!url)('예약 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let owner: WorkActor;
  const base = (over: Partial<WorkContext> = {}): WorkContext => ({
    store: createPgWorkStore(pool),
    files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-reserve-'))),
    generator: { compose: async () => { throw new Error('부르지 않음'); } },
    generatorMode: 'llm',
    renderer: unavailableRenderer,
    resolveModel: async () => 'claude-sonnet-4-6',
    checkLimit: async () => ({ allowed: true }),
    log: async () => {},
    now: () => new Date(),
    ...over,
  });

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    const orgId = randomUUID(), deptId = randomUUID(), userId = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상기관']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [deptId, '기획팀', `d-${deptId.slice(0, 8)}`, orgId]);
    await pool.query('INSERT INTO users (id, email, department_id) VALUES ($1, $2, $3)', [userId, `${userId}@test.local`, deptId]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    owner = { userId, organizationId: orgId, departmentId: deptId, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  async function claimedGenerate(ctx: WorkContext): Promise<{ task: WorkTaskRow; run: WorkRunRow }> {
    const task = await svc.createTask(ctx, owner, { workflowKey: 'official-letter', title: '예약 시험', form: { facts: '사실', recipients: ['기획팀장'] } });
    const { run } = await ctx.store.enqueueRun({ taskId: task.id, organizationId: owner.organizationId, operation: 'generate', idempotencyKey: `rsv-${randomUUID()}`, payload: {}, payloadHash: 'a'.repeat(64), baseVersion: 0, inputVersionId: null, requestedBy: owner.userId });
    const [claimed] = await ctx.store.claimRuns('rsv-worker', 120, 1, run.id);
    return { task, run: claimed };
  }

  it('예약하면 한도 확인이 자기 예약을 빼고 보고, 끝나면 푼다', async () => {
    const seen: unknown[] = [];
    const released: string[] = [];
    const ctx = base({
      reserveUsage: async () => ({ ok: true, id: 'rsv-1' }),
      releaseUsage: async (id) => { released.push(id); },
      checkLimit: async (_d, _u, opts) => { seen.push(opts); return { allowed: false, message: '한도' }; },
    });
    const { run } = await claimedGenerate(ctx);
    const out = await processRun(ctx, run, 'rsv-worker');
    expect(out.error?.code).toBe('USAGE_LIMIT');
    expect(seen).toEqual([{ excludeReservationId: 'rsv-1' }]);
    expect(released).toEqual(['rsv-1']);
  });

  it('모자라면 시작하지 않는다 — 기다리면 될 거절은 다시 시도, 아니면 끝', async () => {
    let checked = false;
    const reject = (reservedKrw: number) => base({
      reserveUsage: async (_d, _u, amountKrw) => ({ ok: false, scope: 'department', amountKrw, leftKrw: 100, reservedKrw }),
      releaseUsage: async () => { throw new Error('풀 예약 없음'); },
      checkLimit: async () => { checked = true; return { allowed: true }; },
    });
    const hard = reject(0);
    const a = await claimedGenerate(hard);
    const outA = await processRun(hard, a.run, 'rsv-worker');
    expect(outA.finish).toBe('failed');
    expect(outA.error).toMatchObject({ code: 'USAGE_LIMIT', retryable: false });
    expect(outA.error?.safeMessage).toContain('부서의 이번 달 남은 한도가 100원');
    const soft = reject(5_000);
    const b = await claimedGenerate(soft);
    const outB = await processRun(soft, b.run, 'rsv-worker');
    expect(outB.error).toMatchObject({ code: 'USAGE_RESERVED', retryable: true });
    expect(outB.finish).toBe('requeued');
    expect(checked).toBe(false);
  });

  it('금액 어림 — AI 수정 < 초안 만들기, 현행화 업무는 원가 상한 이상', async () => {
    const ctx = base();
    const letter = await svc.createTask(ctx, owner, { workflowKey: 'official-letter', title: '어림', form: { facts: '사실', recipients: ['기획팀장'] } });
    const run = (operation: string) => ({ operation } as WorkRunRow);
    const gen = await estimateWorkRunKrw(ctx, run('generate'), letter);
    const rev = await estimateWorkRunKrw(ctx, run('revise'), letter);
    expect(rev).toBeLessThan(gen);
    expect(gen).toBeGreaterThan(100);
    const report = { ...letter, workflow_key: 'report' } as WorkTaskRow;
    expect(await estimateWorkRunKrw(ctx, run('generate'), report)).toBeGreaterThanOrEqual(2000);
  });
});
