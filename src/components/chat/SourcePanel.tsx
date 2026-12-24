'use client';

import { useEffect, useState } from 'react';
import SourceTextViewer from './SourceTextViewer';
import SourceDock from './SourceDock';
import { useWideScreen } from '@/lib/use-wide-screen';
import type { RetrievedChunk } from '@/lib/db';
import { sourcePlaceLabel, sourceTitleLabel, sourceNumber, sourceOriginalHref, sourceTextHref } from './source-label';

/**
 * 원본·원문을 로그인 대신 다른 자격으로 여는 창(직원 바로 묻기 0143)이 주는 길 — 주지 않으면 대화 화면 그대로
 * (`/api/documents/{id}/original` 링크·`…/text`).
 */
export type SourceDocAccess = {
  canOpenOriginal(source: RetrievedChunk): boolean;
  openOriginal(source: RetrievedChunk): void;
  textRequest(source: RetrievedChunk): { href: string; init?: RequestInit } | null;
  /** 붙는 창의 '원본(PDF)' 탭이 창 안에 띄울 주소(2026-12-24) — 없으면 그 탭은 새 탭 열기를 안내한다. 못 받으면 null */
  originalUrl?(source: RetrievedChunk): Promise<string | null>;
};

interface SourcePanelProps {
  /** 연 근거. null이면 닫혀 있다 */
  source: RetrievedChunk | null;
  onClose: () => void;
  docAccess?: SourceDocAccess;
}

/**
 * 답변 근거 문서 — 오른쪽에서 미끄러져 나오는 창(2026-10-23).
 * 출처 칩이나 답변 속 `[n]`을 누르면 그 근거의 문서 이름·쪽·절·원문을 보인다.
 * × · 바깥 누르기 · Esc로 닫는다. 원문은 NODA 근거 묶음의 그 번호 글이다(옛 메시지는 원문이 없다).
 */
export default function SourcePanel({ source, onClose, docAccess }: SourcePanelProps) {
  const open = source !== null;

  const [viewing, setViewing] = useState(false);
  // 원문에서 보기 창이 열려 있으면 Esc는 그 창만 닫는다(그 창이 따로 듣는다) — 근거 창까지 함께 닫히지 않게
  useEffect(() => {
    if (!open || viewing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, viewing, onClose]);

  const title = source ? sourceTitleLabel(source) : '';
  const text = source?.text?.trim() ?? '';
  const originalHref = source && !docAccess ? sourceOriginalHref(source) : null;
  const canOpenOriginal = !!source && (docAccess ? docAccess.canOpenOriginal(source) : !!originalHref);
  const plainTextHref = source && !docAccess ? sourceTextHref(source) : null;
  const textRequest = source ? (docAccess ? docAccess.textRequest(source) : plainTextHref ? { href: plainTextHref } : null) : null;
  // 다른 근거를 열거나 창을 닫으면 원문 보기도 닫는다
  useEffect(() => { setViewing(false); }, [source]);
  const hasPage = typeof source?.page === 'number' && source.page > 0;

  // 넓은 화면은 화면을 덮지 않고 오른쪽 절반에 붙는 창(2026-12-24) — 문서 글을 바로 불러와 근거 자리를 칠한다
  const wide = useWideScreen();
  useEffect(() => { if (wide) setViewing(false); }, [wide]);
  if (wide) return <SourceDock source={source} onClose={onClose} docAccess={docAccess} />;

  return (
    <>
      {/* 바깥 — 누르면 닫힌다 */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/10 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="답변 근거 문서"
        aria-hidden={!open}
        className={`fixed top-0 right-0 z-50 h-full w-full sm:w-[440px] bg-white border-l border-slate-200 flex flex-col transition-transform duration-200 ease-out ${open ? 'translate-x-0 shadow-2xl' : 'translate-x-full invisible'}`}
      >
        {source && (
          <>
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div className="min-w-0 border-l-4 border-ws-accent pl-3">
                <div className="text-sm font-bold text-slate-900">답변 근거 문서</div>
                <div className="text-xs text-slate-500 mt-0.5 truncate" title={title}>
                  [{sourceNumber(source)}] {title}
                </div>
                {source.scope !== 'common' && typeof source.effectiveFrom === 'string' && (
                  <div className="text-xs text-slate-500 mt-0.5">시행 {source.effectiveFrom}</div>
                )}
                {source.scope === 'common' && (
                  <div className="text-xs text-ws-accent mt-0.5">
                    공통 기준{typeof source.editionYear === 'number' ? ` · ${source.editionYear}년 판` : ''}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="근거 창 닫기"
                className="flex-shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 mb-3">
                {sourcePlaceLabel(source) && <span>{sourcePlaceLabel(source)}</span>}
                {source.ocr && (
                  <span
                    title="원문을 글자 인식으로 읽어 숫자·글자가 다를 수 있습니다"
                    className="inline-block bg-amber-50 border border-amber-200 text-amber-800 rounded px-1.5 py-px text-[10px] font-medium"
                  >
                    스캔 판독
                  </span>
                )}
              </div>
              {text ? (
                <div className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words">{text}</div>
              ) : (
                <p className="text-sm text-slate-500">
                  이 답변에는 근거 원문이 저장돼 있지 않습니다(이전에 받은 답변). 문서 이름과 위치로 원문을 확인해 주세요.
                </p>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 space-y-2">
              {textRequest && text && (
                <button
                  type="button"
                  onClick={() => setViewing(true)}
                  className="mr-2 inline-flex items-center gap-1.5 rounded-lg border border-ws-accent/30 px-3 py-1.5 text-xs font-semibold text-ws-accent hover:bg-ws-accent/5"
                >
                  원문에서 보기
                </button>
              )}
              {docAccess && source && canOpenOriginal && (
                <button
                  type="button"
                  onClick={() => docAccess.openOriginal(source)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-ws-accent/30 px-3 py-1.5 text-xs font-semibold text-ws-accent hover:bg-ws-accent/5"
                >
                  {hasPage ? `원본에서 p.${source.page} 열기` : '원본 열기'}
                </button>
              )}
              {originalHref && (
                <a
                  href={originalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-ws-accent/30 px-3 py-1.5 text-xs font-semibold text-ws-accent hover:bg-ws-accent/5"
                >
                  {hasPage ? `원본에서 p.${source.page} 열기` : '원본 열기'}
                </a>
              )}
              <p className="text-[11px] text-slate-400">
                AI가 이 근거를 보고 답했습니다. 중요한 내용은 원문 문서에서 다시 확인하세요.
                {canOpenOriginal ? ' PDF는 그 쪽으로 열리고, 다른 형식은 원본 파일을 내려받습니다.' : ''}
              </p>
            </div>
          </>
        )}
      </aside>
      {viewing && source && textRequest && (
        <SourceTextViewer href={textRequest.href} init={textRequest.init} title={title} passage={text} onClose={() => setViewing(false)} />
      )}
    </>
  );
}
