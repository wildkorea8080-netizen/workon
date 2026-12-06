// src/lib/work/template-labels.ts
// 기관 양식의 칸 이름 고치기(2026-12-06) — 기관 양식은 자동으로 찾은 자리 이름(표의 '건 명', '총무과 / 연락처' 등)을 그대로 써서,
// 업무가 꼭 쓰는 칸('제목'·'수신')과 이름이 다르면 그 칸이 비어 '필수 칸 비어 있음'이 남았다. 기관 전체 관리자가 자리마다 이름을 정하면
// 그 양식으로 만드는 다음 초안부터 그 이름으로 칸을 만든다. 파일(바이트)은 바꾸지 않는다 — 자리 번호(s1…)는 같은 파일이면 언제나 같다.
// 정한 이름은 양식 판의 manifest.labels(자리 id → 이름)에 둔다.

export const SLOT_LABEL_MAX = 60;

type SlotLike = { id: string; label: string };

/** manifest에 둔 이름 정하기(자리 id → 이름) — 꼴이 틀린 값은 무시 */
export function slotLabelOverrides(manifest: unknown): Record<string, string> {
  const raw = (manifest as { labels?: unknown } | null)?.labels;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'string' && v) out[k] = v;
  return out;
}

/** 자리에 정한 이름을 입힌다(정하지 않은 자리는 자동으로 찾은 이름 그대로) */
export function applySlotLabels<T extends SlotLike>(slots: T[], manifest: unknown): T[] {
  const o = slotLabelOverrides(manifest);
  return slots.map((s) => (o[s.id] ? { ...s, label: o[s.id] } : s));
}

/** 칸 이름 다듬기 — NFC·제어/보이지 않는 글자 빼기·공백 하나로 */
export function cleanSlotLabel(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * 바꿀 이름 계획 — 입력은 자리 id → 새 이름(빈 글이면 자동 이름으로 되돌림). 모르는 자리·60자 넘음·두 자리가 같은 이름이면 거절.
 * 돌려주는 labels는 자동 이름과 다른 것만 남긴 전체 정하기
 */
export function planSlotLabels(
  slots: SlotLike[],
  current: Record<string, string>,
  input: unknown,
): { ok: true; labels: Record<string, string>; changed: number } | { ok: false; message: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, message: '바꿀 칸 이름을 보내 주세요.' };
  const byId = new Map(slots.map((s) => [s.id, s]));
  const next: Record<string, string> = { ...current };
  let changed = 0;
  for (const [id, raw] of Object.entries(input as Record<string, unknown>)) {
    const slot = byId.get(id);
    if (!slot) return { ok: false, message: '이 양식에 없는 자리입니다. 새로 고쳐 다시 시도해 주세요.' };
    const label = cleanSlotLabel(raw);
    if (label.length > SLOT_LABEL_MAX) return { ok: false, message: `칸 이름은 ${SLOT_LABEL_MAX}자까지 적을 수 있습니다.` };
    const before = next[id] ?? slot.label;
    if (!label || label === slot.label) delete next[id];
    else next[id] = label;
    if ((next[id] ?? slot.label) !== before) changed += 1;
  }
  const effective = slots.map((s) => next[s.id] ?? s.label);
  const dup = effective.find((l, i) => effective.indexOf(l) !== i);
  if (dup) return { ok: false, message: `칸 이름 '${dup}'이(가) 두 자리에 있습니다. 자리마다 다른 이름을 적어 주세요.` };
  for (const id of Object.keys(next)) if (!byId.has(id)) delete next[id];
  return { ok: true, labels: next, changed };
}
