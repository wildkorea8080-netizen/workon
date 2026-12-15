'use client';

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ANSWER_MARKDOWN_COMPONENTS, fixKoreanEmphasis } from '@/components/chat/answer-markdown';
import { actionErrorText } from '@/lib/ok-json';
import { readAppStream } from '@/lib/apps/stream';
import { APP_REVISE_PRESETS, APP_REVISE_MAX, reviseMessage } from '@/lib/apps/revise-spec';

type Version = { label: string; text: string };

/**
 * 입력형 앱 결과 바로 고쳐 달라고 하기(2026-12-11) — 같은 대화에 이어 묻는다(AI가 앞 결과를 보고 고침).
 * 고친 글이 결과 자리에 나오고(`onRevised`), 앞 판은 접어서 본다. 한글 파일은 언제나 마지막으로 고친 글로 만든다(실행 화면이 넘긴 글)
 */
export default function AppRevisePanel({ agentId, conversationId, current, onStart, onDelta, onDone, onFail }: {
  agentId: string;
  conversationId: string;
  /** 지금 결과 자리에 보이는 글 — 고치기 전 판으로 남긴다 */
  current: string;
  onStart(): void;
  onDelta(text: string): void;
  onDone(text: string): void;
  /** 실패하면 앞 글로 되돌린다 */
  onFail(previous: string): void;
}) {
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const busyRef = useRef(false);
  const controller = useRef<AbortController | null>(null);

  // 다른 실행(새 대화)으로 바뀌면 고친 판 기록을 비운다
  useEffect(() => { setVersions([]); setError(null); setRequest(''); }, [conversationId]);
  useEffect(() => () => controller.current?.abort(), []);

  async function send(text: string) {
    const msg = reviseMessage(text);
    if (!msg.ok) { setError(msg.message); return; }
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(null);
    const previous = current;
    const ctrl = new AbortController(); controller.current = ctrl;
    onStart();
    let acc = '';
    try {
      const response = await fetch('/api/chat', {
        method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent_id: agentId, conversation_id: conversationId, message: msg.text }),
      });
      if (!response.ok || !response.body || !response.headers.get('Content-Type')?.includes('text/event-stream')) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error?.message || '고쳐 달라는 요청을 보내지 못했습니다.');
      }
      await readAppStream(response.body, (name, data) => {
        if (name === 'delta' && typeof data.text === 'string') { acc += data.text; onDelta(acc); }
      });
      if (!acc.trim()) throw new Error('고친 글을 받지 못했습니다. 다시 요청해 주세요.');
      setVersions((v) => [...v, { label: v.length === 0 ? '처음 초안' : `고친 글 ${v.length}`, text: previous }]);
      setRequest('');
      onDone(acc);
    } catch (failure) {
      if (ctrl.signal.aborted) return;
      setError(actionErrorText(failure, '고쳐 달라는 요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'));
      onFail(previous);
    } finally {
      busyRef.current = false; setBusy(false);
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <h3 className="text-sm font-semibold text-slate-800">고쳐 달라고 하기</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">결과가 마음에 들지 않으면 고칠 점을 적어 보내세요. 원하는 글이 나올 때까지 몇 번이든 됩니다(요청마다 AI 사용량이 기록됩니다).</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {APP_REVISE_PRESETS.map((p) => (
          <button key={p.key} type="button" disabled={busy} onClick={() => void send(p.prompt)}
            className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-40">
            {p.label}
          </button>
        ))}
      </div>
      <textarea value={request} disabled={busy} onChange={(e) => setRequest(e.target.value)} maxLength={APP_REVISE_MAX} rows={3}
        placeholder="예) 협회명은 한국식품산업협회로, 회신 기한은 12월 20일로 넣고 조금 더 짧게"
        className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 disabled:bg-slate-100" />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy || !request.trim()} onClick={() => void send(request)}
          className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-50">
          {busy ? '고치는 중…' : '이대로 고쳐 주세요'}
        </button>
        {error && <span role="alert" className="text-sm text-red-600">{error}</span>}
      </div>
      {versions.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-slate-500">앞 판 보기({versions.length}개)</summary>
          <div className="mt-2 space-y-3">
            {versions.map((v, i) => (
              <div key={i} className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="mb-1 text-xs font-semibold text-slate-500">{v.label}</div>
                <div className="prose prose-sm max-w-none break-words leading-6"><ReactMarkdown remarkPlugins={[remarkGfm]} components={ANSWER_MARKDOWN_COMPONENTS}>{fixKoreanEmphasis(v.text)}</ReactMarkdown></div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
