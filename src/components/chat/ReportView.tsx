'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';
import { ANSWER_MARKDOWN_COMPONENTS, fixKoreanEmphasis } from './answer-markdown';
import { copyAnswer, COPY_FAILED_TEXT } from '@/lib/answer-copy';
import { isReportLike, reportHeadingId, reportOutline, reportTitle, REPORT_VIEW_BUTTON } from '@/lib/report-outline';

/**
 * 긴 답을 '보고서 보기'로(2026-12-25) — 제목이 셋 이상인 답·앱 결과를 넓은 창에서 왼쪽 목차와 함께 본다.
 * 글은 저장된 답 그대로다(AI를 다시 부르지 않음). 위쪽 '복사'는 답변 복사와 같고, 내려받기는 부르는 쪽이 준 한글 파일 내보내기 칸이다.
 */
export function ReportView({ content, exportSlot, onClose }: { content: string; exportSlot?: ReactNode; onClose: () => void }) {
  const shown = useMemo(() => fixKoreanEmphasis(content), [content]);
  const outline = useMemo(() => reportOutline(shown), [shown]);
  const [copied, setCopied] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Esc로 닫는다. 뒤 화면이 함께 밀리지 않게 창이 열린 동안 바깥 스크롤을 멈춘다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  // 그린 제목의 줄 번호로 목차의 차례를 찾아 자리 이름을 붙인다(그리는 횟수를 세지 않는다 — 같은 제목을 두 번 그려도 어긋나지 않게).
  // 목차와 화면이 같은 글을 보도록 둘 다 다듬은 글(`shown`)에서 만든다
  const indexOfLine = useMemo(() => new Map(outline.map((o, i) => [o.line, i] as const)), [outline]);
  const heading = (Tag: 'h1' | 'h2' | 'h3', className: string) =>
    function Heading({ children, node }: { children?: ReactNode; node?: { position?: { start?: { line?: number } } } }) {
      const index = indexOfLine.get(node?.position?.start?.line ?? -1);
      return <Tag id={index === undefined ? undefined : reportHeadingId(index)} className={`scroll-mt-4 ${className}`}>{children}</Tag>;
    };
  const headings: Components = {
    h1: heading('h1', 'mb-3 mt-6 text-xl font-bold first:mt-0'),
    h2: heading('h2', 'mb-2 mt-6 border-b border-slate-200 pb-1 text-lg font-bold'),
    h3: heading('h3', 'mb-1.5 mt-4 text-base font-semibold'),
    // 긴 계산식·코드 줄이 창을 옆으로 밀지 않게 줄을 바꾼다(운영 화면에서 찾음 — 본문 전체에 가로 스크롤이 생겼다)
    pre: ({ children }) => <pre className="my-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs leading-6">{children}</pre>,
  };

  const go = (index: number) => {
    bodyRef.current?.querySelector(`#${reportHeadingId(index)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const copy = async () => {
    const ok = await copyAnswer(content);
    setCopied(ok ? '복사했습니다' : COPY_FAILED_TEXT);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={REPORT_VIEW_BUTTON} className="fixed inset-0 z-[60] flex flex-col bg-white">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{reportTitle(outline)}</h2>
        {copied && <span role="status" className="text-xs text-slate-500">{copied}</span>}
        <button type="button" onClick={copy} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">복사</button>
        {exportSlot && (
          <button type="button" aria-expanded={exporting} onClick={() => setExporting((v) => !v)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
            한글 파일로 받기
          </button>
        )}
        <button ref={closeRef} type="button" onClick={onClose} className="rounded-lg bg-ws-accent px-3 py-1.5 text-xs font-semibold text-white">닫기</button>
      </header>
      {exportSlot && exporting && <div className="max-h-[45vh] overflow-y-auto border-b border-slate-200 bg-slate-50 px-4 py-2">{exportSlot}</div>}
      <div className="flex min-h-0 flex-1">
        <nav aria-label="목차" className="hidden w-64 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 p-3 md:block">
          <p className="mb-2 text-xs font-semibold text-slate-500">목차</p>
          <ul className="space-y-0.5">
            {outline.map((item, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  className={`w-full rounded px-2 py-1 text-left text-xs leading-snug text-slate-700 hover:bg-white hover:text-ws-accent-text ${item.level === 1 ? 'font-semibold' : item.level === 3 ? 'pl-6 text-slate-600' : 'pl-4'}`}
                >
                  {item.text}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div ref={bodyRef} className="min-w-0 flex-1 overflow-y-auto">
          {/* 좁은 화면 — 목차를 고르기 칸으로 */}
          <div className="border-b border-slate-100 px-4 py-2 md:hidden">
            <select aria-label="목차" value="" onChange={(e) => { if (e.target.value !== '') go(Number(e.target.value)); }} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">
              <option value="">목차에서 고르기</option>
              {outline.map((item, i) => <option key={i} value={i}>{`${'　'.repeat(item.level - 1)}${item.text}`}</option>)}
            </select>
          </div>
          <article className="mx-auto max-w-3xl break-words px-5 py-6 text-sm leading-7 text-slate-800">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ ...ANSWER_MARKDOWN_COMPONENTS, ...headings }}>{shown}</ReactMarkdown>
          </article>
        </div>
      </div>
    </div>
  );
}

/** 제목이 셋 이상인 답에만 보이는 단추 — 누르면 보고서 보기 창을 연다 */
export function ReportViewButton({ content, exportSlot, className }: { content: string; exportSlot?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const show = useMemo(() => isReportLike(content), [content]);
  if (!show) return null;
  return (
    <>
      <div className={className ?? 'ml-10 mt-1'}>
        <button type="button" onClick={() => setOpen(true)} title="넓은 창에서 왼쪽 목차와 함께 봅니다" className="text-[11px] text-slate-500 underline-offset-2 hover:text-ws-accent-text hover:underline">
          {REPORT_VIEW_BUTTON}
        </button>
      </div>
      {open && <ReportView content={content} exportSlot={exportSlot} onClose={() => setOpen(false)} />}
    </>
  );
}
