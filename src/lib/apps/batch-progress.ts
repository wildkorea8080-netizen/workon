/**
 * 일괄 실행 진행 막대(2026-12-25) — 완료·실패·건너뜀이 전체 줄의 몇 %인지. 잎 파일(화면이 쓴다).
 * 수가 이상해도(0줄·음수·합이 넘침) 막대가 100%를 넘지 않게 앞에서부터 채운다.
 */
export type BatchProgress = { done: number; failed: number; skipped: number; finished: number; label: string };

export function batchProgress(b: { total: number; done: number; failed: number; skipped: number }): BatchProgress {
  const n = (v: number) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const total = n(b.total);
  let left = total;
  const take = (v: number) => { const got = Math.min(n(v), left); left -= got; return got; };
  const done = take(b.done), failed = take(b.failed), skipped = take(b.skipped);
  // 내림 — 셋의 합이 100을 넘지 않는다
  const pct = (v: number) => (total ? Math.floor((v / total) * 100) : 0);
  const finished = done + failed + skipped;
  return { done: pct(done), failed: pct(failed), skipped: pct(skipped), finished, label: `${total.toLocaleString('ko-KR')}줄 중 ${finished.toLocaleString('ko-KR')}줄 끝남` };
}
