// src/lib/agent-order.ts
// 비서 표시 순서(2026-12-11) — 관리자가 보낸 id 순서를 display_order 값으로. 아무것도 가져오지 않는다(잎 파일 — 화면도 읽는다).

export const AGENT_ORDER_MAX = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 보낸 순서(이 기관 비서만, 같은 id는 처음 자리)를 0부터 매기고, 보내지 않은 이 기관 비서는 지금 순서대로 그 뒤에 둔다.
 * 값이 바뀌는 것만 돌려준다. 보낸 것 중 이 기관 비서가 하나도 없으면 404(목록이 낡음)
 */
export function planAgentOrder(
  order: unknown[],
  current: { id: string; display_order: number | null }[],
): { ok: true; updates: { id: string; display_order: number }[] } | { ok: false; status: 400 | 404; message: string } {
  if (order.some((id) => typeof id !== 'string' || !UUID.test(id))) return { ok: false, status: 400, message: '순서 정보가 올바르지 않습니다.' };
  const mine = new Map(current.map((a) => [a.id.toLowerCase(), a]));
  const picked: string[] = [];
  for (const raw of order as string[]) {
    const id = raw.toLowerCase();
    if (mine.has(id) && !picked.includes(id)) picked.push(id);
  }
  if (picked.length === 0) return { ok: false, status: 404, message: '순서를 바꿀 비서를 찾지 못했습니다. 목록을 새로 고친 뒤 다시 해 주세요.' };
  const rest = current.map((a) => a.id.toLowerCase()).filter((id) => !picked.includes(id));
  const updates: { id: string; display_order: number }[] = [];
  [...picked, ...rest].forEach((id, i) => {
    const row = mine.get(id)!;
    if (row.display_order !== i) updates.push({ id: row.id, display_order: i });
  });
  return { ok: true, updates };
}

/** 목록에서 한 줄 옮기기 — `to`가 'top'이면 맨 위로, -1·1이면 한 칸 위·아래. 범위 밖이면 그대로 */
export function moveInList<T>(list: T[], index: number, to: -1 | 1 | 'top'): T[] {
  if (index < 0 || index >= list.length) return list;
  const target = to === 'top' ? 0 : index + to;
  if (target < 0 || target >= list.length || target === index) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}
