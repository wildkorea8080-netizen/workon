'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import WorkShell, { Card, ErrorNote, PageTitle } from '@/components/work/WorkShell';
import { TaskTable } from '@/components/work/WorkHome';
import { api, TASK_STATUS_LABEL } from '@/lib/work/client';
import { emptyListText } from '@/lib/ok-json';
import type { TaskDto } from '@/components/work/types';

// '전체'는 보관한 작업을 뺀다(서버가 상태를 고르지 않으면 보관함을 뺌) — 보관함은 따로
const FILTERS = ['', 'needs_review', 'processing', 'ready', 'draft', 'completed', 'archived'];

/** 내 작업함 — 내가 주인이거나 공유받은 작업만. 상태·제목으로 거르고 다음 쪽을 이어 본다 */
function TasksList() {
  const params = useSearchParams();
  const [status, setStatus] = useState(params.get('status') ?? '');
  // 기한 임박(2026-12-06 — 사이드바 '확인할 일'의 링크) — 끝나지 않은 작업 중 기한이 이틀 안이거나 지난 것
  const [dueSoon, setDueSoon] = useState(params.get('due') === 'soon');
  const [items, setItems] = useState<TaskDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(false);
  // 제목 찾기 — 치는 동안 0.3초 기다렸다 묻는다
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  // 거르기를 빨리 바꾸면 늦게 온 앞 거르기의 응답을 버린다
  const requestSeq = useRef(0);

  const load = useCallback(
    async (next: string | null) => {
      const seq = ++requestSeq.current;
      setLoading(true);
      const q = new URLSearchParams({ limit: '20' });
      if (status) q.set('status', status);
      if (query) q.set('q', query);
      if (dueSoon) q.set('due', 'soon');
      if (next) q.set('cursor', next);
      const r = await api<{ items: TaskDto[]; nextCursor: string | null }>(`/api/work/tasks?${q}`);
      if (seq !== requestSeq.current) return;
      setLoading(false);
      if (!r.ok) {
        setError(r.error.message);
        // 첫 쪽을 못 읽었으면 앞 거르기의 작업을 새 거르기 결과처럼 남기지 않는다('더 보기' 실패는 읽은 쪽 그대로)
        if (!next) { setItems([]); setCursor(null); setUnread(true); }
        return;
      }
      setError(null);
      setUnread(false);
      setItems((prev) => (next ? [...prev, ...r.data.items] : r.data.items));
      setCursor(r.data.nextCursor);
    },
    [status, query, dueSoon]
  );
  useEffect(() => {
    void load(null);
  }, [load]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageTitle title="내 작업함" subtitle="내가 만든 작업과 공유받은 작업입니다." />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={60}
        placeholder="작업 제목으로 찾기"
        aria-label="작업 제목으로 찾기"
        className="mb-3 w-full max-w-md rounded-lg border border-[#DCE3EC] bg-white px-3 py-2 text-[14px]"
      />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="상태로 거르기">
        {FILTERS.map((f) => (
          <button
            key={f || 'all'}
            onClick={() => setStatus(f)}
            aria-pressed={status === f}
            className={`rounded-lg border px-3 py-1.5 text-[14px] ${status === f ? 'border-[#003087] bg-[#003087] text-white' : 'border-[#DCE3EC] bg-white hover:border-[#003087]'}`}
          >
            {f === 'archived' ? '보관함' : f ? TASK_STATUS_LABEL[f] : '전체'}
          </button>
        ))}
        <button
          onClick={() => setDueSoon((v) => !v)}
          aria-pressed={dueSoon}
          className={`rounded-lg border px-3 py-1.5 text-[14px] ${dueSoon ? 'border-amber-600 bg-amber-600 text-white' : 'border-[#DCE3EC] bg-white hover:border-amber-600'}`}
        >
          기한 임박
        </button>
      </div>
      <ErrorNote message={error} />
      <Card className="p-0 overflow-x-auto">
        {!loading && items.length === 0 ? <div className="p-6 text-[15px] text-slate-600">{emptyListText(unread, query ? `'${query}'이(가) 제목에 든 작업이 없습니다.` : dueSoon ? '기한이 이틀 안이거나 지난 작업이 없습니다.' : '해당하는 작업이 없습니다.', '작업 목록을')}</div> : <TaskTable tasks={items} />}
      </Card>
      {cursor && (
        <button onClick={() => load(cursor)} className="mt-4 rounded-lg border border-[#DCE3EC] bg-white px-4 py-2 text-[14px] hover:border-[#003087]">
          더 보기
        </button>
      )}
    </div>
  );
}

export default function TasksPage() {
  return (
    <WorkShell>
      <Suspense fallback={null}>
        <TasksList />
      </Suspense>
    </WorkShell>
  );
}
