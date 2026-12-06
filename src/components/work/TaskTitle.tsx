'use client';

import { useState } from 'react';
import { api } from '@/lib/work/client';
import { isImeComposing } from '@/lib/ime';
import { useInFlight } from '@/lib/use-in-flight';
import type { TaskDetailDto } from './types';

/** 작업 제목 — 결과 파일 이름·표 제목에 들어가므로 고칠 수 있는 사람은 바꿀 수 있다(2026-12-06, 서버 PATCH는 있었고 화면이 없었다) */
export const TASK_TITLE_MAX = 200;

/** 서버(updateTaskMeta)와 같은 다듬기 — 공백 하나로·앞뒤 떼기 */
export function cleanTaskTitle(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export default function TaskTitle({
  taskId,
  title,
  revision,
  canEdit,
  busy,
  onSaved,
}: {
  taskId: string;
  title: string;
  revision: number;
  canEdit: boolean;
  busy: boolean;
  onSaved: (detail: TaskDetailDto) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const flight = useInFlight();

  const save = () =>
    flight.run('title', async () => {
      const next = cleanTaskTitle(text);
      if (!next || next.length > TASK_TITLE_MAX) return setError(`작업 제목을 1~${TASK_TITLE_MAX}자로 적어 주세요.`);
      if (next === title) {
        setEditing(false);
        return setError(null);
      }
      const r = await api<TaskDetailDto>(`/api/work/tasks/${taskId}`, { method: 'PATCH', json: { revision, title: next } });
      if (!r.ok) return setError(r.error.message);
      setError(null);
      setEditing(false);
      onSaved(r.data);
    });

  if (!editing) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="break-keep text-[22px] font-bold md:truncate">{title}</h1>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setText(title);
              setError(null);
              setEditing(true);
            }}
            disabled={busy}
            title={busy ? 'AI가 처리하는 중에는 바꿀 수 없습니다' : '작업 제목 바꾸기 — 다음에 만드는 파일 이름부터 바뀝니다'}
            className="shrink-0 whitespace-nowrap text-[13px] text-[#003087] hover:underline disabled:text-slate-400"
          >
            이름 바꾸기
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          value={text}
          maxLength={TASK_TITLE_MAX}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e)) void save();
            if (e.key === 'Escape') setEditing(false);
          }}
          aria-label="작업 제목"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-[16px]"
        />
        <button type="button" onClick={() => void save()} disabled={flight.running !== null} className="whitespace-nowrap rounded-lg bg-[#003087] px-3 py-1.5 text-[14px] font-semibold text-white disabled:bg-slate-300">
          {flight.running ? '저장 중…' : '저장'}
        </button>
        <button type="button" onClick={() => setEditing(false)} disabled={flight.running !== null} className="whitespace-nowrap text-[14px] text-slate-500 hover:underline">
          취소
        </button>
      </div>
      <p className="mt-1 text-[12px] text-slate-500">이미 만든 판의 파일 이름은 그대로이고, 다음에 만드는 파일부터 새 이름이 들어갑니다.</p>
      {error && <p role="alert" className="mt-1 text-[13px] text-red-700">{error}</p>}
    </div>
  );
}
