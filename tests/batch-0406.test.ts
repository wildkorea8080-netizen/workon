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
import type { TemplateVersionRow } from '@/lib/work/store/types';
import * as admin from '@/lib/work/admin';
import { applySlotLabels, cleanSlotLabel, planSlotLabels, slotLabelOverrides } from '@/lib/work/template-labels';

/**
 * 기관 양식의 칸 이름 고치기(2026-12-06) — 자동으로 찾은 자리 이름('건 명')이 업무가 꼭 쓰는 칸('제목')과 다르면 그 칸이 비었다.
 */
const url = process.env.WORK_TEST_DATABASE_URL;
const root = path.resolve(__dirname, '..');
const slots = [
  { id: 's1', label: '건 명', kind: 'cell' as const, hint: null },
  { id: 's2', label: '받는 곳', kind: 'cell' as const, hint: null },
  { id: 's3', label: '내용', kind: 'section' as const, hint: null },
];

describe('칸 이름 규칙', () => {
  it('다듬기·입히기', () => {
    expect(cleanSlotLabel('  제​목 \n')).toBe('제 목');
    expect(slotLabelOverrides({ labels: { s1: '제목', s2: 3 } })).toEqual({ s1: '제목' });
    expect(slotLabelOverrides({ labels: [] })).toEqual({});
    expect(applySlotLabels(slots, { labels: { s1: '제목' } }).map((s) => s.label)).toEqual(['제목', '받는 곳', '내용']);
  });
  it('계획 — 바꾸기·되돌리기·겹침·모르는 자리·길이', () => {
    expect(planSlotLabels(slots, {}, { s1: '제목', s2: '수신' })).toEqual({ ok: true, labels: { s1: '제목', s2: '수신' }, changed: 2 });
    expect(planSlotLabels(slots, { s1: '제목' }, { s1: '', s2: '받는 곳' })).toEqual({ ok: true, labels: {}, changed: 1 });
    expect(planSlotLabels(slots, { s1: '제목' }, { s1: '제목' })).toEqual({ ok: true, labels: { s1: '제목' }, changed: 0 });
    expect(planSlotLabels(slots, {}, { s1: '내용' })).toMatchObject({ ok: false });
    expect(planSlotLabels(slots, {}, { s9: '제목' })).toMatchObject({ ok: false });
    expect(planSlotLabels(slots, {}, { s1: '가'.repeat(61) })).toMatchObject({ ok: false });
    expect(planSlotLabels(slots, {}, null)).toMatchObject({ ok: false });
  });
  it('실행기가 초안의 칸을 만들 때 정한 이름을 입힌다', () => {
    expect(readFileSync(path.join(root, 'src/lib/work/runs/executor.ts'), 'utf8')).toContain('fieldsFromSlots(applySlotLabels(read.slots, tv.manifest), impl.requiredFieldLabels)');
    expect(readFileSync(path.join(root, 'src/components/admin/WorkAdmin.tsx'), 'utf8')).toContain("action: 'labels', labels: labelDraft");
  });
});

describe.skipIf(!url)('칸 이름 고치기 — 실제 Postgres', () => {
  let pool: pg.Pool;
  let ctx: WorkContext;
  let whole: WorkActor, sub: WorkActor;
  let tv: TemplateVersionRow;

  beforeAll(async () => {
    if (/supabase\.(co|com)|pooler\./.test(url!)) throw new Error('운영 DB 주소로 보입니다 — 시험 DB를 쓰세요');
    pool = new pg.Pool({ connectionString: url, max: 4 });
    ctx = {
      store: createPgWorkStore(pool),
      files: createLocalWorkFiles(mkdtempSync(path.join(tmpdir(), 'workon-labels-'))),
      generator: { compose: async () => { throw new Error('부르지 않음'); } },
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
    whole = { userId, organizationId: orgId, departmentId: deptId, isAdmin: true, managedDepartmentIds: [deptId], managesWholeOrganization: true };
    sub = { ...whole, managesWholeOrganization: false };
    tv = await ctx.store.insertTemplateVersion({
      organization_id: orgId, source: 'upload', builtin_ref: null, agent_template_id: null, storage_path: `work/${orgId}/templates/x.hwpx`,
      name: '기관 공문', file_name: '기관 공문.hwpx', format: 'hwpx', sha256: 'b'.repeat(64), version: 1, status: 'mapped',
      manifest: { slots }, supported: {}, verification: null, created_by: userId,
    } as Omit<TemplateVersionRow, 'id' | 'created_at'>);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('기관 전체 관리자가 정하면 목록·업무 맞춤이 그 이름으로, 하위 부서 관리자는 403', async () => {
    await expect(admin.setTemplateLabels(ctx, sub, tv.id, { s1: '제목' })).rejects.toMatchObject({ status: 403 });
    const dto = await admin.setTemplateLabels(ctx, whole, tv.id, { s1: '제목', s2: '수신' });
    expect(dto.slots.map((s) => [s.id, s.label, s.autoLabel])).toEqual([['s1', '제목', '건 명'], ['s2', '수신', '받는 곳'], ['s3', '내용', '내용']]);
    const stored = await ctx.store.getTemplateVersion(tv.id, whole.organizationId);
    expect((stored!.manifest as { labels?: unknown }).labels).toEqual({ s1: '제목', s2: '수신' });
    expect((stored!.manifest as { slots?: unknown[] }).slots).toHaveLength(3);
    const ev = await pool.query("SELECT details FROM work_events WHERE type = 'template.labels_changed' AND details->>'template_id' = $1", [tv.id]);
    expect(ev.rows[0].details).toMatchObject({ changed: 2 });
    await expect(admin.setTemplateLabels(ctx, whole, tv.id, { s1: '수신' })).rejects.toMatchObject({ status: 400 });
  });

  it('사용 중지한 양식·다른 기관 양식은 고치지 않는다', async () => {
    await expect(admin.setTemplateLabels(ctx, { ...whole, organizationId: randomUUID() }, tv.id, { s1: '제목' })).rejects.toMatchObject({ status: 404 });
    await pool.query("UPDATE work_template_versions SET status = 'retired' WHERE id = $1", [tv.id]);
    await expect(admin.setTemplateLabels(ctx, whole, tv.id, { s1: '건명' })).rejects.toMatchObject({ status: 409 });
  });
});
