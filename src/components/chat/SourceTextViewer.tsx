'use client';

import { useEffect, useRef, useState } from 'react';
import { locatePassage } from './source-locate';
import { DOC_TEXT_FAILED, loadDocText, type DocText } from './source-dock';

type TextState = { fileName?: string; text: string; truncated: boolean };

/**
 * 문서 글 + 근거 자리 칠하기 — '원문에서 보기' 창과 넓은 화면의 붙는 창(2026-12-24)이 함께 쓴다.
 * 원본을 글로 다시 읽어 보이고, 근거 발췌의 자리를 글자·숫자만 맞대 찾아(`locatePassage`) 칠하고 그곳으로 내린다.
 * 같은 문서는 이 탭에서 한 번만 읽는다(`loadDocText`). 못 찾으면 글만 보이고 그렇다고 알린다. 원본 서식(표 선·글꼴)은 보이지 않는다
 */
export function SourceTextBody({ href, init, passage, onLoaded }: { href: string; init?: RequestInit; passage: string; onLoaded?: (fileName: string | null) => void }) {
  const [state, setState] = useState<TextState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const markRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let live = true;
    setState(null);
    setError(null);
    void loadDocText(href, async (): Promise<DocText> => {
      const res = await fetch(href, init);
      const body = (await res.json().catch(() => null)) as { ok?: boolean; data?: TextState; error?: { message?: string } } | null;
      return res.ok && body?.ok && body.data ? { ok: true, data: body.data } : { ok: false, message: body?.error?.message ?? DOC_TEXT_FAILED };
    }).then((result) => {
      if (!live) return;
      if (result.ok) { setState(result.data); onLoaded?.(result.data.fileName ?? null); }
      else { setError(result.message); onLoaded?.(null); }
    });
    return () => { live = false; };
    // init(열쇠 머리글)·onLoaded는 href와 함께 정해진다 — 그릴 때마다 새 값이라 deps에 넣지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [href]);

  const found = state ? locatePassage(state.text, passage) : null;
  // 다른 근거(같은 문서)를 누르면 발췌만 바뀐다 — 그 자리로 다시 내린다
  useEffect(() => { markRef.current?.scrollIntoView({ block: 'center' }); }, [found?.start, state]);

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!state) return <p role="status" className="text-sm text-slate-500">원문을 읽는 중…</p>;
  return (
    <>
      <p className={`mb-3 text-xs ${found ? 'text-slate-500' : 'text-amber-700'}`}>
        {found ? '노란색이 AI가 본 근거의 자리입니다.' : '근거의 자리를 원문에서 찾지 못했습니다 — 글 전체를 보입니다.'}
        {state.truncated ? ' 원문이 길어 앞부분만 보입니다.' : ''} 원본 서식(표 선·글꼴)은 보이지 않습니다.
      </p>
      <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
        {found ? (
          <>
            {state.text.slice(0, found.start)}
            <mark ref={markRef} className="rounded bg-yellow-200 px-0.5">{state.text.slice(found.start, found.end)}</mark>
            {state.text.slice(found.end)}
          </>
        ) : state.text}
      </div>
    </>
  );
}

/**
 * 원문에서 보기(2026-11-06) — 좁은 화면의 근거 창에서 여는 가운데 창. 넓은 화면은 붙는 창(`SourceDock`)이 같은 글을 바로 보인다
 */
export default function SourceTextViewer({ href, init, title, passage, onClose }: { href: string; init?: RequestInit; title: string; passage: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="원문에서 보기" className="flex h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900">원문에서 보기</div>
            <div className="truncate text-xs text-slate-500" title={title}>{title}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="원문 보기 닫기" className="h-8 w-8 flex-shrink-0 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <SourceTextBody href={href} init={init} passage={passage} />
        </div>
      </div>
    </div>
  );
}
