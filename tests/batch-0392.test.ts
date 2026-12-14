// tests/batch-0392.test.ts
// 보고서의 1쪽 요약(2026-12-05) — 카탈로그의 선택 산출물. 모델을 다시 부르지 않고 그 판의 큰 항목 줄을 표준 보고서 양식에 담는다
// (숫자가 늘 본문과 같고, 본문을 고치면 그 판으로 다시 나온다). 못 만들어도 보고서·검토 완료는 막지 않는다.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import JSZip from 'jszip';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import { mockGenerator } from '@/lib/work/generation/compose';
import type { WorkContext } from '@/lib/work/context';
import type { WorkActor } from '@/lib/work/types';
import * as svc from '@/lib/work/services';
import { runWorker } from '@/lib/work/runs/worker';
import { createSourceUpload, confirmSource } from '@/lib/work/sources';
import { getWorkflowImpl, outputKeysOf, requiredOutputKeysOf } from '@/lib/work/workflows';
import { headlineLines, summaryValues, summaryRenderedLines, SUMMARY_TOTAL_CHARS, SUMMARY_PAGE_LINES } from '@/lib/work/workflows/report-summary';

describe('요약 고르기(순수)', () => {
  it('상위 표시 줄만, 없으면 하위 글머리가 아닌 줄, 그것도 없으면 앞 줄', () => {
    expect(headlineLines('□ 추진 배경\n ○ 세부 1\n ○ 세부 2\n□ 추진 실적 120,000천원\n - 하위', 4)).toEqual(['□ 추진 배경', '□ 추진 실적 120,000천원']);
    expect(headlineLines('사업은 계획대로 추진됨.\n○ 참여 312명\n만족도 82점', 4)).toEqual(['사업은 계획대로 추진됨.', '만족도 82점']);
    expect(headlineLines('○ 하나\n○ 둘\n○ 셋', 2)).toEqual(['○ 하나', '○ 둘']);
    expect([...headlineLines(`□ ${'가'.repeat(300)}`, 1)[0]].length).toBe(110);
  });

  it('제목에 (1쪽 요약), 숫자는 본문 그대로, 한 쪽 글자 수 안', () => {
    const body = Array.from({ length: 8 }, (_, i) => `□ 항목 ${i + 1} — 집행액 ${(i + 1) * 1000}천원 ${'설명'.repeat(30)}\n ○ 세부`).join('\n');
    const v = summaryValues([
      { label: '제목', value: '하반기 홍보사업 진행 현황' }, { label: '작성일', value: '2026. 12. 5.' }, { label: '작성부서', value: '기획팀' },
      { label: '개요', value: body }, { label: '주요 내용', value: body }, { label: '향후 계획', value: body }, { label: '추진 경과', value: body },
    ]);
    expect(v['제목']).toBe('하반기 홍보사업 진행 현황 (1쪽 요약)');
    expect(v['작성부서']).toBe('기획팀');
    const all = ['개요', '추진 경과', '주요 내용', '향후 계획'].map((l) => v[l]).join('\n');
    expect([...all].length).toBeLessThanOrEqual(SUMMARY_TOTAL_CHARS);
    for (const n of all.match(/[\d,]+천원/g) ?? []) expect(body).toContain(n);
    expect(all).not.toContain('○ 세부');
  });

  it('칸 다섯이 모두 길면 칸마다 한 줄로 — 한글에서 접히는 줄까지 어림해 한 쪽 안(2026-12-14 한글로 열어 보니 2쪽으로 넘쳤다)', () => {
    const long = (head: string) => Array.from({ length: 6 }, (_, i) => `□ ${head} ${i + 1}: ${'사업 추진 현황과 성과를 점검하고 개선 과제를 정리한다. '.repeat(3)}\n ○ 세부`).join('\n');
    const labels = ['개요', '추진 경과', '주요 내용', '향후 계획', '건의 사항'];
    const v = summaryValues([{ label: '제목', value: '2027년 사업계획' }, ...labels.map((label) => ({ label, value: long(label) }))]);
    const lines = labels.reduce((n, l) => n + summaryRenderedLines(v[l]), 0);
    expect(lines).toBeLessThanOrEqual(SUMMARY_PAGE_LINES);
    for (const l of labels) expect(v[l].split('\n')).toHaveLength(1);
    expect(summaryRenderedLines('□ 짧음\n\n' + '가'.repeat(100))).toBe(1 + 3);
  });

  it('기관 양식처럼 칸 이름이 다르면 본문 칸을 모아 주요 내용으로', () => {
    const v = summaryValues([{ label: '제목', value: 'x' }, { label: '현황', value: '□ 현황 하나' }, { label: '대책', value: '□ 대책 하나' }]);
    expect(v['주요 내용']).toBe('□ 현황 하나\n□ 대책 하나');
  });

  it('보고서는 요약을 함께 만들지만 검토 완료는 요약을 요구하지 않는다', () => {
    const impl = getWorkflowImpl('report')!;
    expect(outputKeysOf(impl)).toEqual(['report', 'summary']);
    expect(requiredOutputKeysOf(impl)).toEqual(['report']);
    expect(requiredOutputKeysOf(getWorkflowImpl('meeting')!)).toEqual(['minutes', 'followups']);
  });
});

const url = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!url)('1쪽 요약 파일(실제 Postgres·실제 양식)', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let actor: WorkActor;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-sum-'))),
      generator: mockGenerator,
      generatorMode: 'mock',
      renderer: unavailableRenderer,
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => undefined,
      now: () => new Date(),
    };
    const orgId = randomUUID();
    const dept = randomUUID();
    const u = randomUUID();
    await pool.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [orgId, '가상공공지원재단']);
    await pool.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [dept, '기획팀', `d-${dept.slice(0, 8)}`, orgId]);
    await pool.query("INSERT INTO users (id, email, department_id, role) VALUES ($1, $2, $3, 'USER')", [u, `${u}@t.local`, dept]);
    await pool.query('INSERT INTO work_org_settings (organization_id, home_enabled, new_tasks_enabled) VALUES ($1, true, true)', [orgId]);
    actor = { userId: u, organizationId: orgId, departmentId: dept, isAdmin: false, managedDepartmentIds: [] };
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('보고서를 만들면 같은 판의 1쪽 요약 HWPX가 함께 나온다', async () => {
    const task = await svc.createTask(ctx, actor, { workflowKey: 'report', title: '하반기 홍보사업 진행 현황', form: { reportType: '진행 현황', period: '2026년 하반기' } });
    const bytes = Buffer.from('사업비 120,000천원 중 84,000천원 집행. 참여 312명, 만족도 82점.', 'utf8');
    const up = await createSourceUpload(ctx, task, actor.userId, { fileName: '실적.txt', size: bytes.length, purpose: 'reference' });
    await ctx.files.put(up.path, bytes, 'text/plain');
    await confirmSource(ctx, task, up.sourceId);
    await svc.refreshReadiness(ctx, (await ctx.store.getTask(task.id, actor.organizationId))!);
    const req = await svc.requestGenerate(ctx, actor, task.id, { baseVersion: 0, idempotencyKey: `k-${randomUUID()}` });
    expect((await runWorker(ctx, { workerId: 'sum', runId: req.run.id }))[0].finish).toBe('succeeded');
    const d = await svc.getTaskDetail(ctx, actor, task.id);
    expect(d.producedOutputs).toEqual(['report', 'summary']);
    expect(d.currentArtifacts.map((a) => [a.output_key, a.format, a.validation_status])).toEqual([['report', 'hwpx', 'valid'], ['summary', 'hwpx', 'valid']]);
    expect(d.currentArtifacts[1].file_name).toContain('1쪽 요약');
    const row = (await pool.query("SELECT storage_path FROM work_artifacts WHERE task_id = $1 AND output_key = 'summary'", [task.id])).rows[0];
    const zip = await JSZip.loadAsync((await ctx.files.get(row.storage_path))!);
    const xml = (await Promise.all(Object.keys(zip.files).filter((n) => /Contents\/section\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async('string')))).join('');
    expect(xml).toContain('하반기 홍보사업 진행 현황 (1쪽 요약)');
    expect(xml).not.toContain('{{');
  });
});
