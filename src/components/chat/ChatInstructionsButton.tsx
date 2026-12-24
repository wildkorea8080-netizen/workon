'use client';

import { useEffect, useRef, useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { CHAT_INSTRUCTIONS_MAX, CHAT_INSTRUCTIONS_PLACEHOLDER, CHAT_INSTRUCTIONS_UNREAD, cleanInstructions } from '@/lib/chat-instructions-spec';

/**
 * 내 답변 지침(2026-12-01, 0140) — 소속·직급·문체·형식을 한 번 적어 두면 이 화면에서 보내는 모든 질문에 붙는다
 * (입력형 앱 실행에는 붙지 않는다). 저장은 서버가 본인 것만 받는다. 못 읽으면 '없음'으로 보이지 않고 저장을 막는다
 */
export default function ChatInstructionsButton({ onActiveChange }: { onActiveChange?: (active: boolean) => void } = {}) {
  const [open, setOpen] = useState(false);
  /** 저장된 지침 — null은 아직 못 읽음 */
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { running, run } = useInFlight();
  const ticket = useRef(0);

  const load = () => {
    const mine = ++ticket.current;
    setUnread(false);
    setError(null);
    void requestJson('/api/my/instructions').then((r) => {
      if (mine !== ticket.current) return;
      const text = (r.body as { data?: { text?: unknown } } | null)?.data?.text;
      if (r.ok && typeof text === 'string') { setSaved(text); setDraft(text); }
      else { setSaved(null); setUnread(true); setError(serverErrorText(r.body, CHAT_INSTRUCTIONS_UNREAD)); }
    });
  };

  // 단추에 '적용 중'을 보이려고 처음 한 번 읽는다. 열 때마다 다시 읽는다(다른 탭에서 바꿨을 수 있다)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { setNotice(null); load(); } }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const cleaned = cleanInstructions(draft);
  const changed = saved !== null && cleaned !== null && cleaned !== saved;

  const save = (text: string) => run('save', async () => {
    setError(null);
    setNotice(null);
    const r = await requestJson('/api/my/instructions', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    const stored = (r.body as { data?: { text?: unknown } } | null)?.data?.text;
    if (!r.ok || typeof stored !== 'string') { setError(serverErrorText(r.body, '지침을 저장하지 못했습니다.')); return; }
    ++ticket.current; // 저장 앞에 걸어 둔 읽기가 늦게 와 덮지 않게
    setSaved(stored);
    setDraft(stored);
    setNotice(stored ? '저장했습니다 — 다음 질문부터 붙습니다.' : '지침을 지웠습니다.');
  });

  const active = Boolean(saved);
  // 접힌 도구 칸 밖에서도 '지침이 붙는다'를 보이게 알린다(2026-12-25)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onActiveChange?.(active); }, [active]);
  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="내 답변 지침"
        aria-expanded={open}
        title={active ? '내 답변 지침이 모든 질문에 붙습니다' : '소속·문체를 한 번 적어 두면 모든 질문에 붙습니다'}
        className={`h-8 rounded-lg px-2 text-xs font-medium hover:bg-white ${active ? 'text-ws-accent-text' : 'text-slate-500 hover:text-ws-accent'}`}
      >
        {active ? '지침 ✓' : '지침'}
      </button>
      {open && (
        <div role="dialog" aria-label="내 답변 지침" className="absolute bottom-10 left-0 z-30 w-96 max-w-[85vw] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-semibold text-slate-700">내 답변 지침</span>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400 hover:text-slate-700">닫기</button>
          </div>
          <p className="pb-2 text-[11px] text-slate-500">한 번 적어 두면 이 화면에서 보내는 모든 질문에 붙습니다(입력형 앱 실행에는 붙지 않음). 비서의 지시와 어긋나면 비서의 지시를 따릅니다.</p>
          {error && <p role="alert" className="pb-1 text-xs text-red-600">{error}</p>}
          {notice && <p role="status" className="pb-1 text-xs text-emerald-700">{notice}</p>}
          {unread ? (
            <button type="button" onClick={load} className="text-xs font-medium text-ws-accent-text hover:underline">다시 불러오기</button>
          ) : saved === null ? (
            <p role="status" className="py-3 text-xs text-slate-500">불러오는 중…</p>
          ) : (
            <>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={5}
                maxLength={CHAT_INSTRUCTIONS_MAX}
                placeholder={CHAT_INSTRUCTIONS_PLACEHOLDER}
                aria-label="내 답변 지침"
                className="w-full resize-y rounded border border-slate-300 px-2 py-1.5 text-sm"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">{draft.trim().length.toLocaleString('ko-KR')} / {CHAT_INSTRUCTIONS_MAX.toLocaleString('ko-KR')}자</span>
                <div className="flex gap-1">
                  {saved && (
                    <button type="button" onClick={() => save('')} disabled={running !== null} className="rounded px-2 py-1 text-xs text-slate-500 hover:text-red-600 disabled:text-slate-300">지우기</button>
                  )}
                  <button type="button" onClick={() => cleaned !== null && save(cleaned)} disabled={!changed || running !== null} className="rounded bg-ws-accent px-2 py-1 text-xs font-semibold text-white disabled:bg-slate-200">
                    {running === 'save' ? '저장 중…' : '저장'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
