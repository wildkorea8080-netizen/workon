import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { readAttachment } from '@/lib/attachments/reader';
import { aggregateCollection, parseDecisions, type CollectionSourceInput } from '@/lib/work/workflows/collection/aggregate';
import { fixture, fixtureWorkbooks } from './helpers/quarterly-fixture';

/**
 * 자료 취합 — 부서·항목 열·금액 단위를 직원이 정하기(2026-12-06). 파일 이름·내용으로 부서를 못 알아본 원자료는
 * '부서를 지정하세요'라며 합산에서 빠지는데, 정할 곳이 화면에 없었다(엔진·저장은 departmentOverrides를 이미 받았다).
 */
const FIELDS = ['예산액', '집행액', '참여자 수', '집행률'];

describe('자료 취합 부서 지정', () => {
  let sources: CollectionSourceInput[];
  let anonymousId: string;

  beforeAll(async () => {
    const files = await fixtureWorkbooks();
    sources = [];
    for (const f of files) {
      const ex = await readAttachment(f.bytes, f.fileName);
      sources.push({ id: f.id, name: f.fileName, sha256: f.sha256, text: ex.text, tables: ex.tables, truncated: ex.tables.some((t) => Boolean(t.truncated)) });
    }
    // 교육팀 자료를 부서 이름이 어디에도 없는 파일로 바꾼다
    const i = sources.findIndex((s) => s.name.includes('교육팀'));
    expect(i).toBeGreaterThanOrEqual(0);
    const s = sources[i];
    anonymousId = s.id;
    const strip = (v: string | undefined) => (v === undefined ? v : v.split('교육팀').join(''));
    sources[i] = { ...s, name: '제출자료(1).xlsx', text: strip(s.text) ?? '', tables: s.tables.map((t) => ({ ...t, caption: strip(t.caption), title: strip(t.title) ?? '' })) };
  });

  it('부서를 못 알아본 원자료는 빠지고, 어디서 고르는지 알린다', () => {
    const r = aggregateCollection({ sources, expectedDepartments: fixture.expectedDepartments, fieldNames: FIELDS, decisions: { allowProvisional: true } });
    expect(r.sources.find((s) => s.id === anonymousId)).toMatchObject({ status: 'no_department', department: null });
    const msg = r.review.find((x) => x.code === 'DEPARTMENT_UNKNOWN')!.message;
    expect(msg).toContain('부서 칸에서 부서를 고르세요');
    expect(r.departments.find((d) => d.name === '교육팀')!.status).toBe('missing');
  });

  it('직원이 고른 부서로 합산된다 — 결과는 이름에 부서가 있을 때와 같다', () => {
    const decisions = parseDecisions({ allowProvisional: true, departmentOverrides: { [anonymousId]: '교육팀' } }, sources.map((s) => s.id), fixture.expectedDepartments);
    const r = aggregateCollection({ sources, expectedDepartments: fixture.expectedDepartments, fieldNames: FIELDS, decisions });
    expect(r.sources.find((s) => s.id === anonymousId)).toMatchObject({ status: 'used', department: '교육팀', departmentBy: 'override' });
    expect(r.departments.find((d) => d.name === '교육팀')!.values['예산액']).toBe(600_000);
    expect(r.totals['예산액']).toBe(fixture.expectedAfterReview.budgetKrw);
    expect(r.review.find((x) => x.code === 'DEPARTMENT_UNKNOWN')).toBeUndefined();
  });

  it('기대 부서 밖의 이름·없는 원자료는 저장된 결정에서 버린다', () => {
    const d = parseDecisions({ departmentOverrides: { [anonymousId]: '없는팀', nope: '교육팀' } }, sources.map((s) => s.id), fixture.expectedDepartments);
    expect(d.departmentOverrides).toEqual({});
  });

  it('제출 현황 화면에 원자료마다 부서 고르기가 있고 결정에 담긴다', () => {
    const src = readFileSync('src/components/work/CollectionView.tsx', 'utf8');
    expect(src).toContain('departmentOverrides: next');
    expect(src).toContain('aria-label={`${s.name} 부서`}');
    expect(src).toContain('자동(파일 이름·내용으로)');
  });

  it('항목 열 — 자동으로 못 찾은 열을 직원이 고르면 그 열로 더한다', () => {
    const renamed = sources.map((x) => (x.id === anonymousId ? { ...x, tables: x.tables.map((t) => ({ ...t, columns: t.columns.map((c) => (c === '예산' ? '편성액' : c)) })) } : x));
    const ids = renamed.map((x) => x.id);
    const auto = aggregateCollection({ sources: renamed, expectedDepartments: fixture.expectedDepartments, fieldNames: FIELDS, decisions: parseDecisions({ allowProvisional: true, departmentOverrides: { [anonymousId]: '교육팀' } }, ids, fixture.expectedDepartments, FIELDS) });
    const s0 = auto.sources.find((x) => x.id === anonymousId)!;
    expect(s0.columnMap['예산액']).toBeNull();
    expect(s0.columns).toContain('편성액');
    expect(auto.departments.find((d) => d.name === '교육팀')!.values['예산액']).toBeNull();
    const picked = aggregateCollection({ sources: renamed, expectedDepartments: fixture.expectedDepartments, fieldNames: FIELDS, decisions: parseDecisions({ allowProvisional: true, departmentOverrides: { [anonymousId]: '교육팀' }, columnOverrides: { [anonymousId]: { 예산액: '편성액' } } }, ids, fixture.expectedDepartments, FIELDS) });
    expect(picked.sources.find((x) => x.id === anonymousId)!.columnMap['예산액']).toBe('편성액');
    expect(picked.departments.find((d) => d.name === '교육팀')!.values['예산액']).toBe(600_000);
    expect(picked.totals['예산액']).toBe(fixture.expectedAfterReview.budgetKrw);
  });

  it('금액 단위 — 파일에 단위가 없으면 막고, 직원이 고르면 그 단위로 맞춘다', () => {
    const biz = sources.find((x) => x.name.includes('사업팀'))!;
    const noUnit = sources.map((x) => (x.id === biz.id ? { ...x, tables: x.tables.map((t) => ({ ...t, caption: undefined })) } : x));
    const ids = noUnit.map((x) => x.id);
    const dec = { allowProvisional: true, departmentOverrides: { [anonymousId]: '교육팀' } };
    const before = aggregateCollection({ sources: noUnit, expectedDepartments: fixture.expectedDepartments, fieldNames: FIELDS, decisions: parseDecisions(dec, ids, fixture.expectedDepartments, FIELDS) });
    const blocking = before.review.find((x) => x.code === 'UNIT_UNKNOWN')!;
    expect(blocking.severity).toBe('blocking');
    expect(blocking.message).toContain('금액 단위를 고르세요');
    const after = aggregateCollection({ sources: noUnit, expectedDepartments: fixture.expectedDepartments, fieldNames: FIELDS, decisions: parseDecisions({ ...dec, sourceUnits: { [biz.id]: '천원' } }, ids, fixture.expectedDepartments, FIELDS) });
    expect(after.review.find((x) => x.code === 'UNIT_UNKNOWN')).toBeUndefined();
    expect(after.sources.find((x) => x.id === biz.id)!.units['예산액']).toBe('천원');
    expect(after.totals['예산액']).toBe(fixture.expectedAfterReview.budgetKrw);
    expect(after.review.find((x) => x.code === 'UNIT_CONVERTED')!.message).toContain('단위를 직원이 천원(으)로 정함');
  });

  it('단위·열 결정도 정해 둔 값만 남긴다', () => {
    const ids = sources.map((x) => x.id);
    const d = parseDecisions({ sourceUnits: { [ids[0]]: '만원', [ids[1]]: '천원', nope: '원' }, columnOverrides: { [ids[0]]: { 예산액: '예산', 없는항목: '집행', 집행액: '' }, nope: { 예산액: 'x' } } }, ids, fixture.expectedDepartments, FIELDS);
    expect(d.sourceUnits).toEqual({ [ids[1]]: '천원' });
    expect(d.columnOverrides).toEqual({ [ids[0]]: { 예산액: '예산' } });
  });

  it('제출 현황 화면에 열·금액 단위 고르기가 있다', () => {
    const src = readFileSync('src/components/work/CollectionView.tsx', 'utf8');
    expect(src).toContain('columnOverrides: all');
    expect(src).toContain('sourceUnits: next');
    expect(src).toContain('금액 단위(파일에 없을 때)');
  });
});
