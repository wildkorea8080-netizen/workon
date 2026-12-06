// src/lib/work/workflows/items/edit.ts
import type { NewReviewItem } from '../../store/types';
import { normalizeDate } from '../regulations/evidence';
import { RELATIVE, redactSecrets, type ExtractedItem, type ItemFlag } from './verify';
import { flagReviewItems, type ItemsWorkflowSpec } from './specs';

/**
 * 뽑은 항목 직접 고치기(2026-12-06) — 접수공문(처리표)·회의(후속조치표)·인수인계(업무 목록)의 표는 모델이 뽑은 그대로라
 * 직원이 원자료에 없던 기한·담당을 알아도, 잘못 뽑힌 줄이 있어도 작업 안에서 고칠 수 없었다(엑셀을 내려받아 고쳐야 했고,
 * 검토 완료한 판의 파일은 틀린 채 남았다). 직원이 칸 값·구분을 고치거나 줄을 뺀다 — 순수 함수, DB·모델 없음.
 * 직원이 적은 값은 원자료 대조를 하지 않는다(직원이 확인한 값) — 그 칸의 '확인 필요' 표시를 떼고 '직원이 고침'을 남긴다.
 */
export const ITEM_EDIT_MAX_VALUE = 500;

export interface ItemEdit {
  itemId: string;
  /** 열 키 → 새 값(빈 글은 비우기). 규격에 없는 열은 거절 */
  values?: Record<string, string>;
  /** 구분(규격의 선택지만) */
  type?: string;
  /** 줄 빼기 */
  remove?: boolean;
}

export interface ItemsState {
  items: ExtractedItem[];
  extra: { label: string; values: Record<string, string> }[] | null;
}

export type ItemEditResult = { ok: true; state: ItemsState; summary: string } | { ok: false; message: string } | { ok: true; state: null; summary: '' };

function cleanValue(v: string): string {
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s*\n\s*/g, ' ').trim();
}

/** 요청 몸 → ItemEdit(꼴만 — 규격 검사는 applyItemEdit) */
export function parseItemEdit(body: { itemId?: unknown; values?: unknown; type?: unknown; remove?: unknown }): ItemEdit | null {
  if (typeof body.itemId !== 'string' || !/^I\d{1,3}$/.test(body.itemId)) return null;
  const out: ItemEdit = { itemId: body.itemId };
  if (body.remove === true) return { ...out, remove: true };
  if (body.values !== undefined) {
    if (!body.values || typeof body.values !== 'object' || Array.isArray(body.values)) return null;
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.values as Record<string, unknown>)) {
      if (typeof v !== 'string') return null;
      values[k] = v;
    }
    out.values = values;
  }
  if (body.type !== undefined) {
    if (typeof body.type !== 'string') return null;
    out.type = body.type;
  }
  if (!out.values && out.type === undefined) return null;
  return out;
}

export function applyItemEdit(state: ItemsState, wf: ItemsWorkflowSpec, edit: ItemEdit): ItemEditResult {
  const idx = state.items.findIndex((i) => i.id === edit.itemId);
  if (idx < 0) return { ok: false, message: '항목을 찾을 수 없습니다. 새로고침해 주세요.' };
  const item = state.items[idx];
  if (edit.remove) {
    const extra = state.extra?.map((e) => ({ ...e, values: Object.fromEntries(Object.entries(e.values).filter(([k]) => k !== item.id)) })) ?? null;
    return { ok: true, state: { items: state.items.filter((_, n) => n !== idx), extra }, summary: `항목 ${item.id} 뺌` };
  }
  const spec = wf.spec;
  const values = { ...item.values };
  const flags = new Set<ItemFlag>(item.flags);
  const changed: string[] = [];
  let type = item.type;
  if (edit.type !== undefined && edit.type !== item.type) {
    if (!spec.typeColumn.options.includes(edit.type)) return { ok: false, message: `${spec.typeColumn.label}은(는) ${spec.typeColumn.options.join('·')} 중 하나입니다.` };
    type = edit.type;
    changed.push(spec.typeColumn.label);
  }
  for (const [key, raw] of Object.entries(edit.values ?? {})) {
    const col = spec.columns.find((c) => c.key === key);
    if (!col) return { ok: false, message: `고칠 수 없는 칸입니다: ${key}` };
    let v = cleanValue(raw);
    if (v.length > ITEM_EDIT_MAX_VALUE) return { ok: false, message: `${col.label}은(는) ${ITEM_EDIT_MAX_VALUE}자까지 적을 수 있습니다.` };
    if (spec.redactSecrets) {
      const r = redactSecrets(v);
      if (r.removed) return { ok: false, message: '비밀번호·계정 비밀은 적을 수 없습니다. 인수인계는 비밀값 없이 하고 전달은 별도 절차로 하세요.' };
    }
    if (col.type === 'enum' && v && col.options && !col.options.includes(v)) return { ok: false, message: `${col.label}은(는) ${col.options.join('·')} 중 하나입니다.` };
    if (col.type === 'date') {
      const before = values[key] || values[`${key}Text`] || '';
      if (v === before) continue;
      const iso = v ? normalizeDate(v) : null;
      delete values[`${key}Text`];
      flags.delete('date_unverified');
      flags.delete('relative_deadline');
      if (!v) values[key] = '';
      else if (iso) values[key] = iso;
      else {
        // 날짜로 읽히지 않는 글(주기·상대 기한) — 원문 글 칸에 둔다(날짜 칸은 비움)
        values[key] = '';
        values[`${key}Text`] = v;
        if (RELATIVE.test(v)) flags.add('relative_deadline');
      }
      changed.push(col.label);
      continue;
    }
    if ((values[key] ?? '') === v) continue;
    values[key] = v;
    if (col.type === 'person') flags.delete('person_unverified');
    changed.push(col.label);
  }
  if (!changed.length) return { ok: true, state: null, summary: '' };
  const note = `직원이 고침: ${changed.join(', ')}`;
  const notes = [...item.notes.filter((n) => !n.startsWith('직원이 고침:')), note];
  const next: ExtractedItem = { ...item, type, values, flags: [...flags], notes };
  return { ok: true, state: { items: state.items.map((i, n) => (n === idx ? next : i)), extra: state.extra }, summary: `항목 ${item.id} 고침(${changed.join(', ')})` };
}

/**
 * 고친 항목의 확인 사항 — 깃발별 확인 + 업무별 확인(기한 충돌·담당 없음…)을 다시 센다.
 * 원자료에서만 셀 수 있는 메타 확인(META_UNVERIFIED)은 옛 확인 사항에서 그대로 옮긴다.
 */
export function itemsReview(wf: ItemsWorkflowSpec, c: { form: Record<string, unknown>; items: ExtractedItem[]; meta: Record<string, string>; summary: string; hasDepartmentMap: boolean }, previous: NewReviewItem[]): NewReviewItem[] {
  return [
    ...flagReviewItems(c.items),
    ...wf.checks({ form: c.form, items: c.items, meta: c.meta, summary: c.summary, departmentCandidates: c.hasDepartmentMap ? {} : undefined }),
    ...previous.filter((r) => r.code === 'META_UNVERIFIED'),
  ];
}
