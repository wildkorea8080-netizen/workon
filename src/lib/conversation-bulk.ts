// src/lib/conversation-bulk.ts
// 대화 여러 개 지우기(2026-12-01) — 대화는 하나씩만(확인 창을 거쳐) 지울 수 있어, 매일 쓰는 직원이 쌓인 대화를 정리하려면
// 수십 번 눌러야 했다. 목록에서 골라 한 번에 지운다. 지우기는 대화 하나 지우기와 같은 API(`DELETE /api/conversations/{id}` —
// 주인 확인·만든 파일·첨부 저장소 정리)를 하나씩 불러 그 규칙을 그대로 쓴다. 화면 공용 잎 파일 — 아무것도 import하지 않는다

/** 한 번에 지울 수 있는 대화 수 */
export const MAX_BULK_DELETE = 50;

/** 고르기 — 있으면 빼고 없으면 넣는다(상한이면 넣지 않음) */
export function toggleChoice(chosen: ReadonlySet<string>, id: string, max = MAX_BULK_DELETE): Set<string> {
  const next = new Set(chosen);
  if (next.has(id)) next.delete(id);
  else if (next.size < max) next.add(id);
  return next;
}

/**
 * 차례로 지운다 — 하나가 실패해도 나머지는 이어 지우고, 지운 것·못 지운 것을 돌려준다.
 * 한꺼번에 보내지 않는 것은 대화마다 저장소 정리가 따라 서버를 몰아치지 않으려는 것
 */
export async function deleteMany(
  ids: string[],
  del: (id: string) => Promise<boolean>,
  onProgress?: (done: number, total: number) => void,
): Promise<{ deleted: string[]; failed: string[] }> {
  const deleted: string[] = [];
  const failed: string[] = [];
  for (let i = 0; i < ids.length; i++) {
    let ok = false;
    try {
      ok = await del(ids[i]);
    } catch {
      ok = false;
    }
    (ok ? deleted : failed).push(ids[i]);
    onProgress?.(i + 1, ids.length);
  }
  return { deleted, failed };
}

export function bulkAskText(n: number): string {
  return `고른 대화 ${n}개를 지울까요? 대화에서 만든 파일·붙인 파일도 함께 지워지고 되돌릴 수 없습니다.`;
}

export function bulkResultText(deleted: number, failed: number): string | null {
  if (failed === 0) return null;
  return deleted > 0
    ? `${deleted}개를 지웠고 ${failed}개는 지우지 못했습니다 — 남은 대화는 고른 채로 두었습니다. 다시 눌러 주세요.`
    : `대화를 지우지 못했습니다(${failed}개). 잠시 뒤 다시 눌러 주세요.`;
}
