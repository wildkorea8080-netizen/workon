'use client';

import { useEffect, useRef, useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { cleanPromptBody, cleanPromptTitle, SAVED_PROMPT_TITLE_MAX, SAVED_PROMPTS_UNREAD, type SavedPrompt } from '@/lib/saved-prompts-spec';

/**
 * 자주 쓰는 문구(2026-11-29, 0138) — 직원이 자주 치는 지시를 이름을 붙여 두고 입력창에 바로 넣는다.
 * 고르면 넣기만 하고 보내지 않는다(직원이 고쳐 보낼 수 있게). 저장은 지금 입력창의 글로. 서버가 주인을 다시 본다
 */
export default function SavedPromptPicker({ disabled, current, onPick }: {
  disabled: boolean;
  /** 지금 입력창의 글 — '지금 입력을 저장'에 쓴다 */
  current: string;
  onPick: (body: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [prompts, setPrompts] = useState<SavedPrompt[] | null>(null);
  const [unread, setUnread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const { running, run } = useInFlight();
  const ticket = useRef(0);

  useEffect(() => {
    if (!open) return;
    const mine = ++ticket.current;
    setPrompts(null);
    setUnread(false);
    setError(null);
    void requestJson('/api/my/prompts').then((r) => {
      if (mine !== ticket.current) return;
      const data = (r.body as { data?: unknown } | null)?.data;
      if (r.ok && Array.isArray(data)) setPrompts(data as SavedPrompt[]);
      else { setUnread(true); setError(serverErrorText(r.body, SAVED_PROMPTS_UNREAD)); }
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const canSave = !!cleanPromptTitle(title) && !!cleanPromptBody(current) && !unread && prompts !== null;

  const save = () => run('save', async () => {
    setError(null);
    const r = await requestJson('/api/my/prompts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body: current }) });
    const saved = (r.body as { data?: SavedPrompt } | null)?.data;
    if (!r.ok || !saved) { setError(serverErrorText(r.body, '문구를 저장하지 못했습니다.')); return; }
    setTitle('');
    setPrompts((list) => [...(list ?? []), saved].sort((a, b) => a.title.localeCompare(b.title, 'ko')));
  });

  const remove = (p: SavedPrompt) => run(`delete:${p.id}`, async () => {
    setError(null);
    const r = await requestJson(`/api/my/prompts/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
    // 서버가 지운 것만 목록에서 뺀다
    if (!r.ok) { setError(serverErrorText(r.body, `'${p.title}'을(를) 지우지 못했습니다.`)); return; }
    setPrompts((list) => (list ?? []).filter((x) => x.id !== p.id));
  });

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-label="자주 쓰는 문구"
        aria-expanded={open}
        title="자주 쓰는 지시를 저장해 두고 입력창에 넣습니다"
        className="h-8 rounded-lg px-2 text-xs font-medium text-slate-500 hover:text-ws-accent hover:bg-white disabled:text-slate-300 disabled:cursor-not-allowed"
      >
        문구
      </button>
      {open && (
        <div role="dialog" aria-label="자주 쓰는 문구" className="absolute bottom-10 left-0 z-30 w-80 max-w-[85vw] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-xs font-semibold text-slate-700">자주 쓰는 문구</span>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400 hover:text-slate-700">닫기</button>
          </div>
          {error && <p role="alert" className="px-2 pb-1 text-xs text-red-600">{error}</p>}
          {unread ? null : prompts === null ? (
            <p role="status" className="px-2 py-3 text-xs text-slate-500">불러오는 중…</p>
          ) : prompts.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-500">저장한 문구가 없습니다. 입력창에 적은 글을 아래에서 이름을 붙여 저장하세요.</p>
          ) : (
            <ul className="max-h-60 overflow-y-auto">
              {prompts.map((p) => (
                <li key={p.id} className="group flex items-start gap-1 rounded-lg hover:bg-slate-50">
                  <button type="button" onClick={() => { onPick(p.body); setOpen(false); }} title={p.body} className="min-w-0 flex-1 px-2 py-1.5 text-left">
                    <span className="block truncate text-sm font-medium text-slate-800">{p.title}</span>
                    <span className="block truncate text-[11px] text-slate-500">{p.body}</span>
                  </button>
                  <button type="button" onClick={() => remove(p)} aria-label={`'${p.title}' 지우기`} disabled={running !== null} className="px-2 py-1.5 text-[11px] text-slate-400 hover:text-red-600">지우기</button>
                </li>
              ))}
            </ul>
          )}
          {!unread && (
            <div className="mt-1 border-t border-slate-100 px-2 pt-2">
              <div className="flex gap-1">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={SAVED_PROMPT_TITLE_MAX}
                  placeholder="이름(예: 음슴체로)"
                  aria-label="저장할 문구 이름"
                  className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <button type="button" onClick={save} disabled={!canSave || running !== null} className="whitespace-nowrap rounded bg-ws-accent px-2 py-1 text-xs font-semibold text-white disabled:bg-slate-200">
                  {running === 'save' ? '저장 중…' : '지금 입력을 저장'}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{cleanPromptBody(current) ? '입력창에 적은 글을 이 이름으로 저장합니다.' : '입력창에 저장할 글을 먼저 적어 주세요.'}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
