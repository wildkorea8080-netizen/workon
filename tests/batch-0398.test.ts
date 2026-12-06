import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import ExcelJS from 'exceljs';
import { createPgWorkStore } from '@/lib/work/store/pg';
import { createLocalWorkFiles } from '@/lib/work/files';
import { unavailableRenderer } from '@/lib/work/documents/renderer';
import { confirmSource, createSourceUpload } from '@/lib/work/sources';
import type { WorkContext } from '@/lib/work/context';
import type { FieldGenerator } from '@/lib/work/generation/compose';
import type { ItemsModel, ExtractInput } from '@/lib/work/workflows/items/model';
import type { ExtractedItem, RawItem } from '@/lib/work/workflows/items/verify';
import type { WorkActor, WorkTaskRow } from '@/lib/work/types';
import * as svc from '@/lib/work/services';
import { runWorker } from '@/lib/work/runs/worker';
import { applyItemEdit, parseItemEdit, itemsReview } from '@/lib/work/workflows/items/edit';
import { ITEMS_WORKFLOWS } from '@/lib/work/workflows/items/specs';
import { itemEditPatch, itemEditDraft } from '@/components/work/ItemsView';

/**
 * 뽑은 항목 고치기(2026-12-06) — 접수공문·회의·인수인계의 항목 표를 직원이 고치거나 줄을 뺀다.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const key = () => `k-${randomUUID()}`;
const root = path.resolve(__dirname, '..');

const item = (over: Partial<ExtractedItem>): ExtractedItem => ({ id: 'I1', type: '후속조치', values: { content: '수요 조사', owner: '', due: '' }, sourceId: 's', sourceName: '회의 메모.txt', quote: '수요 조사', flags: ['person_unverified', 'date_unverified'], notes: ["관련 담당: '교육팀' — 원자료에 없어 비움"], ...over });

describe('항목 고치기 — 규칙', () => {
  const meeting = ITEMS_WORKFLOWS.meeting;
  it('요청 꼴을 본다', () => {
    expect(parseItemEdit({ itemId: 'I1', values: { owner: '교육팀' } })).toEqual({ itemId: 'I1', values: { owner: '교육팀' } });
    expect(parseItemEdit({ itemId: 'I1', remove: true })).toEqual({ itemId: 'I1', remove: true });
    expect(parseItemEdit({ itemId: 'x', values: {} })).toBeNull();
    expect(parseItemEdit({ itemId: 'I1' })).toBeNull();
    expect(parseItemEdit({ itemId: 'I1', values: { owner: 3 } })).toBeNull();
  });
  it('담당·기한을 채우면 확인 필요 표시를 떼고 직원이 고쳤다고 남긴다', () => {
    const r = applyItemEdit({ items: [item({})], extra: null }, meeting, { itemId: 'I1', values: { owner: ' 교육팀 ', due: '2026. 11. 30.' } });
    expect(r.ok && r.state).toBeTruthy();
    if (!r.ok || !r.state) return;
    const it = r.state.items[0];
    expect(it.values.owner).toBe('교육팀');
    expect(it.values.due).toBe('2026-11-30');
    expect(it.flags).toEqual([]);
    expect(it.notes.at(-1)).toMatch(/직원이 고침: .*관련|직원이 고침:/);
    expect(r.summary).toContain('I1');
  });
  it('날짜로 읽히지 않는 기한은 원문 글 칸에 두고 상대 기한이면 표시한다', () => {
    const r = applyItemEdit({ items: [item({})], extra: null }, meeting, { itemId: 'I1', values: { due: '통보 후 7일 이내' } });
    if (!r.ok || !r.state) throw new Error('실패');
    expect(r.state.items[0].values).toMatchObject({ due: '', dueText: '통보 후 7일 이내' });
    expect(r.state.items[0].flags).toContain('relative_deadline');
  });
  it('구분은 선택지만, 모르는 칸은 거절, 바뀐 것이 없으면 그대로', () => {
    expect(applyItemEdit({ items: [item({})], extra: null }, meeting, { itemId: 'I1', type: '없는 구분' })).toMatchObject({ ok: false });
    expect(applyItemEdit({ items: [item({})], extra: null }, meeting, { itemId: 'I1', values: { nope: 'x' } })).toMatchObject({ ok: false });
    expect(applyItemEdit({ items: [item({})], extra: null }, meeting, { itemId: 'I9', values: { owner: 'x' } })).toMatchObject({ ok: false });
    expect(applyItemEdit({ items: [item({})], extra: null }, meeting, { itemId: 'I1', values: { content: '수요 조사' } })).toEqual({ ok: true, state: null, summary: '' });
  });
  it('인수인계에는 비밀값을 적지 못한다', () => {
    const h = item({ type: '진행 중', values: { task: '입력', status: '', owner: '', due: '', reference: '' }, flags: [] });
    expect(applyItemEdit({ items: [h], extra: null }, ITEMS_WORKFLOWS.handover, { itemId: 'I1', values: { reference: '비밀번호: abc123' } })).toMatchObject({ ok: false });
  });
  it('줄을 빼면 부서 후보 열에서도 빠진다', () => {
    const r = applyItemEdit({ items: [item({}), item({ id: 'I2' })], extra: [{ label: '담당 부서 후보', values: { I1: '기획팀', I2: '총무과' } }] }, meeting, { itemId: 'I1', remove: true });
    if (!r.ok || !r.state) throw new Error('실패');
    expect(r.state.items.map((i) => i.id)).toEqual(['I2']);
    expect(r.state.extra?.[0].values).toEqual({ I2: '총무과' });
  });
  it('확인 사항을 다시 세고 메타 확인은 옮긴다', () => {
    const review = itemsReview(meeting, { form: { participants: ['갑'] }, items: [item({ values: { content: 'x', owner: '교육팀', due: '2026-11-30' }, flags: [] })], meta: {}, summary: '', hasDepartmentMap: false }, [{ severity: 'info', code: 'META_UNVERIFIED', message: '장소 확인', field_ids: [] }]);
    expect(review.map((r) => r.code)).not.toContain('FOLLOWUP_OWNER_DUE');
    expect(review.map((r) => r.code)).toContain('META_UNVERIFIED');
  });
  it('화면은 바뀐 칸만 보낸다', () => {
    const it2 = { id: 'I1', type: '후속조치', values: { content: 'a', owner: '', due: '', dueText: '매월 5일' }, sourceName: null, quote: '', flags: [], notes: [] };
    const cols = [{ key: 'content', label: '내용', type: 'text' }, { key: 'owner', label: '담당', type: 'person' }, { key: 'due', label: '기한', type: 'date' }];
    expect(itemEditDraft(it2, cols)).toEqual({ content: 'a', owner: '', due: '매월 5일' });
    expect(itemEditPatch(it2, cols, { content: 'a', owner: '교육팀', due: '매월 5일' }, '후속조치')).toEqual({ values: { owner: '교육팀' } });
    expect(itemEditPatch(it2, cols, itemEditDraft(it2, cols), '후속조치')).toBeNull();
    expect(itemEditPatch(it2, cols, itemEditDraft(it2, cols), '미결')).toEqual({ type: '미결' });
  });
  it('라우트·작업실이 이어져 있다', () => {
    const route = readFileSync(path.join(root, 'src/app/api/work/tasks/[id]/items/route.ts'), 'utf8');
    expect(route).toContain('svc.editItems(');
    const bench = readFileSync(path.join(root, 'src/components/work/TaskWorkbench.tsx'), 'utf8');
    expect(bench).toContain('onEdit={editItem}');
    expect(bench).toContain('/items`');
  });
});

class FakeItemsModel implements ItemsModel {
  async extract(input: ExtractInput) {
    const id = input.sources[0].id;
    const items: RawItem[] = [
      { type: '결정', sourceId: id, quote: '위원장: 집행 계획 원안 의결', values: { content: '집행 계획 원안 의결', speaker: '위원장' } },
      { type: '제안', sourceId: id, quote: '이위원: 교육 사업 확대 제안', values: { content: '교육 사업 확대', speaker: '이위원' } },
      { type: '후속조치', sourceId: id, quote: '교육 사업 수요 조사', values: { content: '교육 사업 수요 조사', owner: '교육팀', due: '2026-11-30' } },
    ];
    return { items, meta: {}, summary: '', usage: { model: 'claude-sonnet-4-6', input_tokens: 30, output_tokens: 10 }, mode: 'llm' as const };
  }
}
const noGenerator: FieldGenerator = { compose: async () => { throw new Error('부르지 않음'); } };

describe.skipIf(!url)('항목 고치기 — 실제 Postgres·실제 파일', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let actor: WorkActor;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-items-'))),
      generator: noGenerator,
      generatorMode: 'llm',
      renderer: unavailableRenderer,
      items: { model: new FakeItemsModel() },
      resolveModel: async () => 'claude-sonnet-4-6',
      checkLimit: async () => ({ allowed: true }),
      log: async () => {},
      now: () => new Date('2026-10-27T01:00:00Z'),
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

  async function meeting(): Promise<WorkTaskRow> {
    const m = await svc.createTask(ctx, actor, { workflowKey: 'meeting', title: '집행 계획 회의', form: { meetingName: '집행 계획 회의', meetingOn: '2026-10-27', participants: ['사무총장'] } });
    const bytes = Buffer.from('위원장: 집행 계획 원안 의결\n이위원: 교육 사업 확대 제안\n교육 사업 수요 조사', 'utf8');
    const up = await createSourceUpload(ctx, m, actor.userId, { fileName: '회의 메모.txt', size: bytes.length, purpose: 'reference' });
    await ctx.files.put(up.path, bytes, 'text/plain');
    await confirmSource(ctx, m, up.sourceId);
    await svc.refreshReadiness(ctx, (await ctx.store.getTask(m.id, actor.organizationId))!);
    const r = await svc.requestGenerate(ctx, actor, m.id, { baseVersion: 0, idempotencyKey: key() });
    expect((await runWorker(ctx, { workerId: 'w', runId: r.run.id }))[0].finish).toBe('succeeded');
    return m;
  }

  it('후속조치의 담당·기한을 채우면 새 판의 회의록 칸·후속조치표·확인 사항이 함께 바뀐다', async () => {
    const m = await meeting();
    const d1 = await svc.getTaskDetail(ctx, actor, m.id);
    expect(d1.version!.items!.typeOptions).toContain('후속조치');
    expect(d1.review.map((r) => r.code)).toContain('FOLLOWUP_OWNER_DUE');
    const follow = d1.version!.items!.items.find((i) => i.type === '후속조치')!;
    expect(follow.values.owner).toBe(''); // 원문에 없어 비웠다

    await expect(svc.editItems(ctx, actor, m.id, { baseVersion: 9, itemId: follow.id, values: { owner: '교육팀' } })).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    const s = await svc.editItems(ctx, actor, m.id, { baseVersion: 1, itemId: follow.id, values: { owner: '교육팀', due: '2026-11-30' } });
    expect(s.version?.version).toBe(2);
    expect((await runWorker(ctx, { workerId: 'w', runId: s.run!.id }))[0].finish).toBe('succeeded');

    const d2 = await svc.getTaskDetail(ctx, actor, m.id);
    expect(d2.version!.fields.find((f) => f.label === '향후 계획')!.value).toBe('○ 교육 사업 수요 조사 (교육팀 / 2026-11-30)');
    expect(d2.review.map((r) => r.code)).not.toContain('FOLLOWUP_OWNER_DUE');
    expect(d2.review.map((r) => r.code)).not.toContain('ITEM_PERSON_UNVERIFIED');
    const xlsx = d2.currentArtifacts.find((a) => a.output_key === 'followups')!;
    const row = (await ctx.store.getArtifact(xlsx.id, actor.organizationId))!;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await ctx.files.get(row.storage_path))! as unknown as ArrayBuffer);
    const cells = wb.worksheets.flatMap((ws) => ws.getSheetValues().flat().map((v) => String(v ?? '')));
    expect(cells.some((v) => v.includes('교육팀'))).toBe(true);
    expect((await svc.completionGate(ctx, (await ctx.store.getTask(m.id, actor.organizationId))!)).artifactReady).toBe(true);
  });

  it('줄을 빼면 그 칸에서도 빠지지만 직원이 고친 칸은 그대로 둔다', async () => {
    const m = await meeting();
    const d1 = await svc.getTaskDetail(ctx, actor, m.id);
    const decision = d1.version!.fields.find((f) => f.label === '결정 사항')!;
    const saved = await svc.saveDocument(ctx, actor, m.id, { baseVersion: 1, patches: [{ fieldId: decision.id, operation: 'set_value', value: '○ 직원이 다듬은 결정' }] });
    await runWorker(ctx, { workerId: 'w', runId: saved.run!.id });
    const proposal = d1.version!.items!.items.find((i) => i.type === '제안')!;
    const decided = d1.version!.items!.items.find((i) => i.type === '결정')!;
    const s1 = await svc.editItems(ctx, actor, m.id, { baseVersion: 2, itemId: proposal.id, remove: true });
    await runWorker(ctx, { workerId: 'w', runId: s1.run!.id });
    const s2 = await svc.editItems(ctx, actor, m.id, { baseVersion: 3, itemId: decided.id, remove: true });
    await runWorker(ctx, { workerId: 'w', runId: s2.run!.id });
    const d = await svc.getTaskDetail(ctx, actor, m.id);
    expect(d.version!.items!.items.map((i) => i.type)).toEqual(['후속조치']);
    expect(d.version!.fields.find((f) => f.label === '논의 내용')!.value).toBe('');
    expect(d.version!.fields.find((f) => f.label === '결정 사항')!.value).toBe('○ 직원이 다듬은 결정');
  });

  it('남의 작업은 고칠 수 없다', async () => {
    const m = await meeting();
    const other: WorkActor = { ...actor, userId: randomUUID() };
    await expect(svc.editItems(ctx, other, m.id, { baseVersion: 1, itemId: 'I1', remove: true })).rejects.toMatchObject({ status: 404 });
  });
});
