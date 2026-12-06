'use client';

import { useEffect, useState } from 'react';
import { requestJson } from '@/lib/ok-json';

/**
 * 최근 실패한 업무 실행(2026-12-06) — 업무 현황의 실패 수만으로는 모델 키·저장소 장애처럼 여러 직원에게 한꺼번에 생긴 실패를
 * 알아보기 어려웠다. 관리 범위의 최근 30일 실패를 100건까지 보인다. 작업 제목·원문은 없다 — 다시 시도는 그 직원이 작업실에서 한다.
 */
export interface FailedRun { id: string; finishedAt: string; workflow: string; operation: string; code: string | null; message: string | null; department: string | null; requester: string | null }

/** 같은 오류 코드끼리 세어 많은 순 — 한꺼번에 생긴 장애를 알아보기 쉽게 */
export function failedRunCodeCounts(runs: FailedRun[]): { code: string; count: number }[] {
  const by = new Map<string, number>();
  for (const r of runs) by.set(r.code ?? '알 수 없음', (by.get(r.code ?? '알 수 없음') ?? 0) + 1);
  return [...by.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count);
}

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function WorkFailedRuns() {
  const [runs, setRuns] = useState<FailedRun[] | null>(null);
  const [unread, setUnread] = useState(false);

  useEffect(() => {
    void (async () => {
      const r = await requestJson('/api/admin/work-failed-runs');
      if (!r.ok) return setUnread(true);
      setUnread(false);
      setRuns(((r.body as { data?: FailedRun[] }).data) ?? []);
    })();
  }, []);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="text-lg font-semibold">최근 실패한 업무 실행</h2>
      <p className="mt-1 text-sm text-gray-600">관리 범위의 최근 30일 실패(100건까지)입니다. 작업 제목·내용은 보이지 않고, 다시 시도는 그 직원이 작업실에서 합니다.</p>
      {unread ? (
        <p className="mt-2 text-sm text-red-700">실패한 실행 목록을 지금 불러오지 못했습니다.</p>
      ) : runs === null ? (
        <p className="mt-2 text-sm text-gray-500">불러오는 중…</p>
      ) : runs.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">최근 30일 실패한 실행이 없습니다.</p>
      ) : (
        <>
          <p className="mt-3 flex flex-wrap gap-2 text-sm">
            {failedRunCodeCounts(runs).map((c) => (
              <span key={c.code} className="rounded bg-red-50 px-2 py-0.5 text-red-800">{c.code} {c.count}건</span>
            ))}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b text-left text-gray-600">
                  <th scope="col" className="py-1.5">끝난 때</th>
                  <th scope="col" className="py-1.5">업무</th>
                  <th scope="col" className="py-1.5">단계</th>
                  <th scope="col" className="py-1.5">부서·요청자</th>
                  <th scope="col" className="py-1.5">까닭</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 align-top">
                    <td className="whitespace-nowrap py-1.5">{when(r.finishedAt)}</td>
                    <td className="py-1.5">{r.workflow}</td>
                    <td className="whitespace-nowrap py-1.5">{r.operation}</td>
                    <td className="py-1.5 text-gray-700">{[r.department, r.requester].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="py-1.5"><span className="font-mono text-xs text-red-700">{r.code ?? '—'}</span> {r.message ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
