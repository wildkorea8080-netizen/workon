'use client';

import { useEffect, useState } from 'react';
import { SourceTextBody } from './SourceTextViewer';
import type { RetrievedChunk } from '@/lib/db';
import { sourcePlaceLabel, sourceTitleLabel, sourceNumber, sourceOriginalHref, sourceTextHref } from './source-label';
import { SOURCE_DOCK_WIDTH_CLASS, isPdfName } from './source-dock';
import type { SourceDocAccess } from './SourcePanel';

/**
 * 근거를 원본과 나란히 보기(2026-12-24, A3) — 넓은 화면의 근거 창. 화면을 덮지 않고 오른쪽 절반에 붙는다(바깥 막 없음 —
 * 왼쪽 대화를 그대로 읽고 이어 물을 수 있다). 근거를 누르면 문서 글 전체를 바로 불러와 그 자리를 칠하고,
 * PDF는 '원본(PDF)' 탭에서 실제 문서를 그 쪽으로 창 안에 연다. ×·Esc로 닫는다. 좁은 화면은 `SourcePanel`의 예전 창.
 */
export default function SourceDock({ source, onClose, docAccess }: { source: RetrievedChunk | null; onClose: () => void; docAccess?: SourceDocAccess }) {
  const [tab, setTab] = useState<'text' | 'pdf'>('text');
  const [fileName, setFileName] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (!source) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [source, onClose]);

  const documentKey = source ? `${source.scope ?? 'agent'}:${source.documentId}` : '';
  // 다른 문서를 열면 글 보기로 돌아가고 앞 문서의 이름·주소를 버린다(같은 문서의 다른 근거는 탭을 그대로 둔다)
  useEffect(() => { setTab('text'); setFileName(null); }, [documentKey]);
  // 원본 주소는 근거마다 다시 받는다(쪽이 다르고, 서명 주소는 60초만 산다)
  useEffect(() => { setPdfUrl(null); setPdfError(null); }, [source]);
  // 탭을 떠나면 받은 주소를 버린다 — 돌아오면 다시 받는다(죽은 서명 주소·앞 실패를 남기지 않게)
  useEffect(() => { if (tab !== 'pdf') { setPdfUrl(null); setPdfError(null); } }, [tab]);

  // PDF 탭을 눌렀을 때만 원본 주소를 받는다 — 대화 화면은 원본 라우트(그 쪽으로 넘겨 줌), 직원 창은 열쇠로 받은 서명 주소
  useEffect(() => {
    if (tab !== 'pdf' || !source || pdfUrl || pdfError) return;
    // 대화 화면: 원본 라우트에서 서명 주소만 받는다(`as=json`) — 라우트의 307은 프레임 금지 머리글 때문에 프레임에 못 넣는다
    const href = !docAccess ? sourceOriginalHref(source) : null;
    const request: Promise<string | null> | null = docAccess
      ? (docAccess.originalUrl ? docAccess.originalUrl(source) : null)
      : href
        ? fetch(`${href}${href.includes('?') ? '&' : '?'}as=json`).then(async (res) => {
            const body = (await res.json().catch(() => null)) as { ok?: boolean; data?: { url?: string } } | null;
            return res.ok && body?.ok && typeof body.data?.url === 'string' ? body.data.url : null;
          })
        : null;
    if (!request) { setPdfError('원본은 새 탭에서 열어 주세요.'); return; }
    let live = true;
    void request.catch(() => null).then((url) => {
      if (!live) return;
      if (url) setPdfUrl(url); else setPdfError('원본을 지금 열 수 없습니다.');
    });
    return () => { live = false; };
  }, [tab, source, docAccess, pdfUrl, pdfError]);

  if (!source) return null;

  const title = sourceTitleLabel(source);
  const text = source.text?.trim() ?? '';
  const place = sourcePlaceLabel(source);
  const originalHref = !docAccess ? sourceOriginalHref(source) : null;
  const canOpenOriginal = docAccess ? docAccess.canOpenOriginal(source) : !!originalHref;
  const plainTextHref = !docAccess ? sourceTextHref(source) : null;
  const textRequest = docAccess ? docAccess.textRequest(source) : plainTextHref ? { href: plainTextHref } : null;
  const hasPage = typeof source.page === 'number' && source.page > 0;
  const openLabel = hasPage ? `새 탭에서 p.${source.page} 열기` : '새 탭에서 열기';
  const pdf = isPdfName(fileName) && canOpenOriginal;
  const linkClass = 'inline-flex items-center whitespace-nowrap rounded-lg border border-ws-accent/30 px-2.5 py-1 text-xs font-semibold text-ws-accent hover:bg-ws-accent/5';
  const tabClass = (on: boolean) => `whitespace-nowrap border-b-2 px-1 pb-1.5 text-xs font-semibold ${on ? 'border-ws-accent text-ws-accent-text' : 'border-transparent text-slate-500 hover:text-slate-700'}`;

  return (
    <aside aria-label="답변 근거 문서" className={`fixed right-0 top-0 z-50 flex h-full ${SOURCE_DOCK_WIDTH_CLASS} flex-col border-l border-slate-200 bg-white`}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <div className="min-w-0 border-l-4 border-ws-accent pl-3">
          <div className="truncate text-sm font-bold text-slate-900" title={title}>[{sourceNumber(source)}] {title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            {place && <span>{place}</span>}
            {source.scope !== 'common' && typeof source.effectiveFrom === 'string' && <span>시행 {source.effectiveFrom}</span>}
            {source.scope === 'common' && <span className="text-ws-accent">공통 기준{typeof source.editionYear === 'number' ? ` · ${source.editionYear}년 판` : ''}</span>}
            {source.ocr && (
              <span title="원문을 글자 인식으로 읽어 숫자·글자가 다를 수 있습니다" className="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-px text-[10px] font-medium text-amber-800">스캔 판독</span>
            )}
          </div>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          {docAccess && canOpenOriginal && <button type="button" onClick={() => docAccess.openOriginal(source)} className={linkClass}>{openLabel}</button>}
          {originalHref && <a href={originalHref} target="_blank" rel="noopener noreferrer" className={linkClass}>{openLabel}</a>}
          <button type="button" onClick={onClose} aria-label="근거 창 닫기" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button>
        </div>
      </div>

      {pdf && (
        <div role="tablist" className="flex gap-4 border-b border-slate-100 px-5 pt-2">
          <button type="button" role="tab" aria-selected={tab === 'text'} onClick={() => setTab('text')} className={tabClass(tab === 'text')}>글로 보기</button>
          <button type="button" role="tab" aria-selected={tab === 'pdf'} onClick={() => setTab('pdf')} className={tabClass(tab === 'pdf')}>원본(PDF)</button>
        </div>
      )}

      {tab === 'pdf' && pdf ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {pdfError ? <p role="alert" className="px-5 py-4 text-sm text-red-600">{pdfError}</p>
            : !pdfUrl ? <p role="status" className="px-5 py-4 text-sm text-slate-500">원본을 여는 중…</p>
            : <iframe key={pdfUrl} src={pdfUrl} title={`${title} 원본`} className="min-h-0 w-full flex-1 border-0" referrerPolicy="no-referrer" />}
          <p className="border-t border-slate-100 px-5 py-2 text-[11px] text-slate-400">원본이 보이지 않으면 '{openLabel}'로 여세요.</p>
        </div>
      ) : (
        <div key={documentKey} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {!text ? (
            <p className="text-sm text-slate-500">이 답변에는 근거 원문이 저장돼 있지 않습니다(이전에 받은 답변). 문서 이름과 위치로 원문을 확인해 주세요.</p>
          ) : textRequest ? (
            <SourceTextBody href={textRequest.href} init={textRequest.init} passage={text} onLoaded={setFileName} />
          ) : (
            <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{text}</div>
          )}
        </div>
      )}

      <p className="border-t border-slate-100 px-5 py-2 text-[11px] text-slate-400">AI가 이 근거를 보고 답했습니다. 중요한 내용은 원문 문서에서 다시 확인하세요.</p>
    </aside>
  );
}
