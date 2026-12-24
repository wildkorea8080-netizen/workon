'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import SourcePanel, { type SourceDocAccess } from '@/components/chat/SourcePanel';
import { FollowUpChips } from '@/components/chat/FollowUpChips';
import { StaffHandoff } from './StaffHandoff';
import { fillFollowUp } from '@/lib/follow-up-spec';
import { SOURCE_DOCK_PAD_CLASS } from '@/components/chat/source-dock';
import { citationNumber, linkCitations, sourceChipLabel, sourceNumber } from '@/components/chat/source-label';
import { answerCopyMarkdown, citedNumbers } from '@/components/chat/conversation-copy';
import { ANSWER_MARKDOWN_COMPONENTS, fixKoreanEmphasis } from '@/components/chat/answer-markdown';
import { copyAnswer } from '@/lib/answer-copy';
import { isImeComposing } from '@/lib/ime';
import { themeStyle } from '@/lib/theme-color';
import { NUMBER_CHECK_NOTE } from '@/lib/assistant/number-check';
import type { RetrievedChunk } from '@/lib/db';
import { STAFF_ASK_DEVICE_NOTICE, STAFF_ASK_MESSAGES, STAFF_ASK_QUESTION_MAX, STAFF_KEY_HEADER, isStaffKey } from '@/lib/staff-ask/spec';
import { dropLastTurn, historyKey, loadHistory, replaceLastTurn, saveHistory, upsertTurn, type StaffConversation, type StaffTurn } from '@/lib/staff-ask/history';
import type { StaffChunk, StaffConfig } from '@/lib/staff-ask/service';

const SESSION_KEY = 'workon-staff-key';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Pending = { question: string; answer: string; agentId: string; error?: string };

/**
 * 주소 조각(#k=)의 열쇠를 꺼내 이 탭에 두고 주소에서 지운다(새로 고쳐도 이 탭에서는 다시 쓴다). 지우기는 부르는 쪽이 —
 * Next 라우터가 첫 주소(조각 포함)를 기억해 history.replaceState만으로는 조각이 되살아나므로 라우터의 replace로도 지운다
 */
function takeKey(): { key: string | null; fromHash: boolean } {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const fromHash = hash.get('k');
  if (fromHash !== null) {
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
    if (isStaffKey(fromHash)) {
      try { sessionStorage.setItem(SESSION_KEY, fromHash); } catch { /* 이 탭 기억 못 함 — 이번 화면에서만 */ }
      return { key: fromHash, fromHash: true };
    }
    return { key: null, fromHash: true };
  }
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    return { key: isStaffKey(saved) ? saved : null, fromHash: false };
  } catch {
    return { key: null, fromHash: false };
  }
}

async function keyHashPrefix(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

/**
 * 직원 바로 묻기 화면(2026-12-15, 0143) — 그룹웨어 링크(`/staff#k=열쇠`)로 로그인 없이 들어온 직원이 고른 비서에게 묻는다.
 * 근거는 대화 화면과 같게(`[n]` → 근거 창·원본 열기·원문에서 보기), 대화는 이 PC 브라우저(localStorage)에만 둔다
 */
export default function StaffAskChat() {
  const router = useRouter();
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [storeKey, setStoreKey] = useState<string | null>(null);
  const [config, setConfig] = useState<StaffConfig | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [agentId, setAgentId] = useState<string>('');
  const [list, setList] = useState<StaffConversation[]>([]);
  /** 가장 최근 목록 — 답을 받는 동안 지우기·새 대화를 눌러도 답을 저장할 때 그 바뀐 목록에 더한다(지운 대화가 되살아나지 않게) */
  const listRef = useRef<StaffConversation[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [draft, setDraft] = useState('');
  // 답 뒤 이어 물을 질문(2026-12-24) — 마지막 답 하나에만, 이 탭에만
  const [followUps, setFollowUps] = useState<{ at: number; questions: string[] } | null>(null);
  // 담당자에게 질문 남기기(2026-12-24, 0145) — 마지막 답의 기록 번호. 이 탭에만(새 질문을 보내면 버린다)
  const [handoff, setHandoff] = useState<{ at: number; logId: string } | null>(null);
  const askSeq = useRef(0);
  const [busy, setBusy] = useState(false);
  /** 다시 받는 중 — 바꿀 마지막 질문은 가린다 */
  const [retrying, setRetrying] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [source, setSource] = useState<RetrievedChunk | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [showList, setShowList] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const warnedSave = useRef(false);

  // 열쇠 꺼내기 → 화면 설정 → 이 PC의 지난 대화
  useEffect(() => {
    const { key: k, fromHash } = takeKey();
    if (fromHash) router.replace(window.location.pathname + window.location.search, { scroll: false });
    setKey(k);
    if (!k) return;
    void (async () => {
      try {
        const res = await fetch('/api/staff', { headers: { [STAFF_KEY_HEADER]: k } });
        const body = (await res.json().catch(() => null)) as { ok?: boolean; data?: StaffConfig; error?: { message?: string } } | null;
        if (!res.ok || !body?.ok || !body.data) { setFatal(body?.error?.message || STAFF_ASK_MESSAGES.unavailable); return; }
        setConfig(body.data);
        setAgentId(body.data.agents[0]?.id ?? '');
      } catch {
        setFatal(STAFF_ASK_MESSAGES.unavailable);
        return;
      }
      try {
        const sk = historyKey(await keyHashPrefix(k));
        setStoreKey(sk);
        const loaded = loadHistory(localStorage, sk, Date.now());
        listRef.current = loaded;
        setList(loaded);
      } catch {
        setStoreKey(null);
      }
    })();
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback((next: StaffConversation[]) => {
    listRef.current = next;
    setList(next);
    const ok = storeKey ? saveHistory(localStorage, storeKey, next, Date.now()) : false;
    if (!ok && !warnedSave.current) { warnedSave.current = true; setSaveFailed(true); }
  }, [storeKey]);

  const current = useMemo(() => list.find((c) => c.id === currentId) ?? null, [list, currentId]);

  const docAccess = useMemo<SourceDocAccess | undefined>(() => {
    if (!key) return undefined;
    const query = (c: RetrievedChunk, page: boolean) => {
      const p = new URLSearchParams();
      if (c.scope === 'common') p.set('common', '1');
      if (page && typeof c.page === 'number' && c.page > 0) p.set('page', String(c.page));
      const s = p.toString();
      return s ? `?${s}` : '';
    };
    const originalHref = (c: RetrievedChunk) => `/api/staff/documents/${c.documentId.toLowerCase()}/original${query(c, true)}`;
    return {
      canOpenOriginal: (c) => UUID.test(c.documentId),
      // 붙는 창의 '원본(PDF)' 탭이 창 안에 띄울 서명 주소 — 못 받으면 null(그 탭이 새 탭 열기를 안내한다)
      originalUrl: (c) => fetch(originalHref(c), { headers: { [STAFF_KEY_HEADER]: key } })
        .then(async (res) => {
          const body = (await res.json().catch(() => null)) as { ok?: boolean; data?: { url?: string } } | null;
          return res.ok && body?.ok && typeof body.data?.url === 'string' ? body.data.url : null;
        })
        .catch(() => null),
      openOriginal: (c) => {
        // 누르는 순간 빈 창을 먼저 열어 팝업 막기를 피하고, 주소를 받은 뒤 넣는다
        const win = window.open('about:blank', '_blank');
        void fetch(originalHref(c), { headers: { [STAFF_KEY_HEADER]: key } })
          .then(async (res) => {
            const body = (await res.json().catch(() => null)) as { ok?: boolean; data?: { url?: string }; error?: { message?: string } } | null;
            if (res.ok && body?.ok && body.data?.url) {
              if (win) { win.opener = null; win.location.href = body.data.url; } else window.location.href = body.data.url;
            } else {
              win?.close();
              alert(body?.error?.message || '원본을 지금 열 수 없습니다.');
            }
          })
          .catch(() => { win?.close(); alert('원본을 지금 열 수 없습니다.'); });
      },
      textRequest: (c) => (UUID.test(c.documentId) ? { href: `/api/staff/documents/${c.documentId.toLowerCase()}/text${query(c, false)}`, init: { headers: { [STAFF_KEY_HEADER]: key } } } : null),
    };
  }, [key]);

  /** 질문 보내기 — mode: 새 질문 / 다시 받기(마지막 질문을 새 답으로 바꿈) */
  async function ask(question: string, mode: 'new' | 'retry' = 'new') {
    const q = question.trim();
    if (!key || !q || busy || !agentId) return;
    if (q.length > STAFF_ASK_QUESTION_MAX) { setPending({ question: q.slice(0, 80) + '…', answer: '', agentId, error: STAFF_ASK_MESSAGES.badQuestion }); return; }
    const turns = current?.turns ?? [];
    const askedIn = currentId;
    const previousQuestion = mode === 'retry' ? turns[turns.length - 2]?.question : turns[turns.length - 1]?.question;
    setBusy(true);
    setRetrying(mode === 'retry');
    if (mode === 'new') setDraft('');
    setPending({ question: q, answer: '', agentId });
    let answer = '';
    let done: { chunks: StaffChunk[]; unverified: string[]; weekdayNote: string | null; handoffId: string | null } | null = null;
    let error: string | null = null;
    const seq = ++askSeq.current;
    setFollowUps(null);
    setHandoff(null);
    // 답을 화면·이력에 확정한다 — `done`이 오면 바로(뒤따르는 이어 물을 질문을 기다리지 않는다), 끝내 안 왔으면 읽기가 끝난 뒤. 한 번만
    let finished = false;
    let turnAt = 0;
    const finalize = () => {
      if (finished) return;
      finished = true;
      const turn: StaffTurn = done && !error
        ? { question: q, answer, agentId, chunks: done.chunks, unverified: done.unverified, weekdayNote: done.weekdayNote, at: Date.now() }
        : { question: q, answer: error ?? STAFF_ASK_MESSAGES.unavailable, agentId, chunks: [], unverified: [], weekdayNote: null, at: Date.now(), failed: true };
      // 보낼 때의 대화(askedIn)에 더하되 목록은 지금 것으로 — 그 사이 그 대화를 지웠으면 새 대화로 남는다
      const latest = listRef.current;
      if (mode === 'retry' && askedIn && latest.some((c) => c.id === askedIn)) persist(replaceLastTurn(latest, askedIn, turn, Date.now()));
      else {
        const next = upsertTurn(latest, mode === 'retry' ? null : askedIn, turn, Date.now());
        setCurrentId((cur) => (cur === askedIn ? next.id : cur));
        persist(next.list);
      }
      setPending(null);
      setRetrying(false);
      setBusy(false);
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
      turnAt = turn.at;
      if (done && !error && done.handoffId && askSeq.current === seq) setHandoff({ at: turn.at, logId: done.handoffId });
    };
    try {
      const res = await fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json', [STAFF_KEY_HEADER]: key }, body: JSON.stringify({ agentId, question: q, previousQuestion }) });
      if (!res.ok || !res.body || !(res.headers.get('content-type') ?? '').includes('text/event-stream')) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        error = body?.error?.message || STAFF_ASK_MESSAGES.unavailable;
      } else {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done: end, value } = await reader.read();
          if (end) break;
          buf += decoder.decode(value, { stream: true });
          let cut: number;
          while ((cut = buf.indexOf('\n\n')) >= 0) {
            const line = buf.slice(0, cut).replace(/^data: /, '');
            buf = buf.slice(cut + 2);
            let ev: { type?: string; text?: string; chunks?: StaffChunk[]; unverified?: string[]; weekdayNote?: string | null; message?: string; questions?: unknown; handoffId?: unknown };
            try { ev = JSON.parse(line); } catch { continue; }
            if (ev.type === 'delta' && ev.text) { answer += ev.text; setPending((p) => (p ? { ...p, answer } : p)); }
            else if (ev.type === 'done') { done = { chunks: ev.chunks ?? [], unverified: ev.unverified ?? [], weekdayNote: typeof ev.weekdayNote === 'string' ? ev.weekdayNote : null, handoffId: typeof ev.handoffId === 'string' ? ev.handoffId : null }; finalize(); }
            // 답 뒤 이어 물을 질문(2026-12-24) — 답이 확정된 뒤에 온다. 그 사이 새 질문을 보냈으면 버린다. 이 탭에만 든다(브라우저 저장에 넣지 않음)
            else if (ev.type === 'followups') {
              const questions = Array.isArray(ev.questions) ? ev.questions.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 3) : [];
              if (finished && turnAt && questions.length > 0 && askSeq.current === seq) setFollowUps({ at: turnAt, questions });
            }
            else if (ev.type === 'error') error = ev.message || STAFF_ASK_MESSAGES.unavailable;
          }
        }
        if (!done && !error) error = STAFF_ASK_MESSAGES.unavailable;
      }
    } catch {
      error = STAFF_ASK_MESSAGES.unavailable;
    }
    finalize();
  }

  function editLast() {
    if (!current || busy) return;
    const last = current.turns[current.turns.length - 1];
    setDraft(last.question);
    const next = dropLastTurn(list, current.id, Date.now());
    if (!next.some((c) => c.id === current.id)) setCurrentId(null);
    persist(next);
  }

  function removeConversation(id: string) {
    if (!confirm('이 대화를 지울까요? 되돌릴 수 없습니다.')) return;
    if (id === currentId) setCurrentId(null);
    persist(list.filter((c) => c.id !== id));
  }

  function removeAll() {
    if (!confirm('이 PC에 저장된 대화를 모두 지울까요? 되돌릴 수 없습니다.')) return;
    setCurrentId(null);
    persist([]);
  }

  async function copy(i: number, t: StaffTurn) {
    const ok = await copyAnswer(answerCopyMarkdown(t.answer, t.chunks));
    setCopied(ok ? i : -1);
    setTimeout(() => setCopied(null), 2000);
  }

  if (key === undefined) return <p role="status" className="p-6 text-sm text-slate-500">불러오는 중…</p>;
  if (key === null || fatal) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-lg font-bold text-slate-900">직원 바로 묻기</h1>
        <p role="alert" className="mt-3 text-sm text-slate-600">{key === null ? STAFF_ASK_MESSAGES.badKey : fatal}</p>
      </div>
    );
  }
  if (!config) return <p role="status" className="p-6 text-sm text-slate-500">불러오는 중…</p>;

  const theme = themeStyle(config.themeColor) as CSSProperties | null;
  const agentName = (id: string) => config.agents.find((a) => a.id === id)?.name ?? '(지금 없는 비서)';
  const allTurns = current?.turns ?? [];
  const turns = retrying ? allTurns.slice(0, -1) : allTurns;

  return (
    <div style={theme ?? undefined} className="flex h-screen bg-[#F7F8FC] text-slate-900">
      <aside className={`${showList ? 'fixed inset-0 z-30 flex' : 'hidden'} w-full flex-col border-r border-slate-200 bg-white md:static md:flex md:w-64`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <span className="text-sm font-semibold">지난 대화</span>
          <button type="button" onClick={() => setShowList(false)} className="text-xs text-slate-500 md:hidden">닫기</button>
        </div>
        <button type="button" onClick={() => { setCurrentId(null); setShowList(false); }} className="mx-3 mt-3 rounded-lg bg-ws-accent px-3 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover">+ 새 대화</button>
        <ul className="mt-2 flex-1 overflow-y-auto px-2 text-sm">
          {list.length === 0 && <li className="px-2 py-3 text-xs text-slate-400">이 PC에 저장된 대화가 없습니다.</li>}
          {list.map((c) => (
            <li key={c.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 ${c.id === currentId ? 'bg-ws-accent/10' : 'hover:bg-slate-50'}`}>
              <button type="button" onClick={() => { setCurrentId(c.id); setShowList(false); if (config.agents.some((a) => a.id === c.agentId)) setAgentId(c.agentId); }} className="min-w-0 flex-1 truncate text-left">{c.title || '(제목 없음)'}</button>
              <button type="button" onClick={() => removeConversation(c.id)} aria-label="대화 지우기" className="text-xs text-slate-400 hover:text-red-600">지우기</button>
            </li>
          ))}
        </ul>
        {list.length > 0 && <button type="button" onClick={removeAll} className="m-3 text-xs text-slate-500 underline">이 PC의 대화 모두 지우기</button>}
      </aside>

      <main className={`flex min-w-0 flex-1 flex-col ${source ? SOURCE_DOCK_PAD_CLASS : ''}`}>
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <button type="button" onClick={() => setShowList(true)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 md:hidden">지난 대화</button>
          {config.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.logoUrl} alt={config.orgName} className="h-8 max-w-[140px] object-contain object-left" />
          ) : (
            <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-ws-accent text-sm font-bold text-white">{config.orgName.slice(0, 1)}</span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-bold">{config.orgName} 직원 바로 묻기</h1>
            <p className="text-[11px] text-slate-500">AI가 기관 문서를 근거로 답합니다. 중요한 내용은 근거 원문으로 다시 확인하세요.</p>
          </div>
        </header>

        <section aria-label="대화 내용" className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
          {turns.length === 0 && !pending && (
            <div className="mx-auto max-w-2xl pt-8 text-center text-sm text-slate-500">
              {config.agents.length > 1 ? (
                <>
                  <p className="text-base font-semibold text-slate-800">어느 비서에게 물을까요?</p>
                  {/* 비서 고르기는 첫 화면 가운데 카드로 — 머리 오른쪽 끝의 작은 목록은 잘 보이지 않았다(2026-12-17) */}
                  <div role="radiogroup" aria-label="비서 고르기" className="mt-4 grid gap-3 text-left sm:grid-cols-2">
                    {config.agents.map((a) => {
                      const on = a.id === agentId;
                      return (
                        <button
                          key={a.id} type="button" role="radio" aria-checked={on} aria-label={a.name} disabled={busy}
                          onClick={() => setAgentId(a.id)}
                          className={`rounded-xl border-2 bg-white px-4 py-3 transition ${on ? 'border-ws-accent shadow-sm' : 'border-slate-200 hover:border-ws-accent/50'}`}
                        >
                          <span className="flex items-center gap-2">
                            <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-ws-accent' : 'border-slate-300'}`}>
                              {on && <span className="h-2 w-2 rounded-full bg-ws-accent" />}
                            </span>
                            <span className={`text-[15px] font-semibold ${on ? 'text-ws-accent-text' : 'text-slate-800'}`}>{a.name}</span>
                          </span>
                          {a.description && <span className="mt-1 block pl-6 text-xs leading-5 text-slate-500">{a.description}</span>}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-base font-semibold text-slate-800">{agentName(agentId)}</p>
              )}
              <p className="mt-4">궁금한 규정·지침을 물어보세요. 답 속 [1] 같은 번호를 누르면 근거 문서와 원문을 볼 수 있습니다.</p>
            </div>
          )}
          {turns.map((t, i) => {
            const byNumber = new Map(t.chunks.map((c) => [sourceNumber(c), c] as const));
            const isLast = i === turns.length - 1;
            return (
              <div key={`${t.at}-${i}`} className="mx-auto max-w-3xl space-y-2">
                <p className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-ws-accent px-4 py-2.5 text-[14px] text-white">{t.question}</p>
                <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-[#E7E9F1] bg-white px-4 py-3 text-[14px] leading-6">
                  {t.failed ? (
                    <p role="alert" className="text-red-700">{t.answer}</p>
                  ) : (
                    <>
                      <div className="prose prose-sm max-w-none">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            ...ANSWER_MARKDOWN_COMPONENTS,
                            a: ({ href, children }) => {
                              const cite = citationNumber(href);
                              const src = cite !== null ? byNumber.get(cite) : undefined;
                              if (src) {
                                return (
                                  <button type="button" onClick={() => setSource(src as RetrievedChunk)} title="근거 보기" className="mx-0.5 inline-flex items-center rounded bg-ws-accent/10 px-1 align-baseline text-[11px] font-semibold leading-4 text-ws-accent no-underline hover:bg-ws-accent/20">
                                    {children}
                                  </button>
                                );
                              }
                              return href && /^https?:\/\//.test(href) ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <>{children}</>;
                            },
                          }}
                        >
                          {linkCitations(fixKoreanEmphasis(t.answer), new Set(byNumber.keys()))}
                        </ReactMarkdown>
                      </div>
                      {(() => {
                        // 답이 인용한 근거만 칩으로(2026-12-15) — 찾은 조각을 다 늘어놓으면 '찾지 못했습니다' 답에도 근거가 붙어 보였다
                        if (t.chunks.length === 0) return <p className="mt-2 text-[12px] text-slate-500">문서에서 근거를 찾지 못한 답입니다.</p>;
                        const cited = citedNumbers(t.answer, t.chunks);
                        const chip = (c: StaffChunk) => (
                          <button key={`${sourceNumber(c)}-${c.documentId}`} type="button" onClick={() => setSource(c as RetrievedChunk)} className="max-w-full truncate rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[12px] text-slate-700 hover:border-ws-accent/40">
                            [{sourceNumber(c)}] {sourceChipLabel(c)}
                          </button>
                        );
                        if (cited.length > 0) {
                          return <div className="mt-3 flex flex-wrap gap-1.5">{cited.map((n) => byNumber.get(n)).filter((c): c is StaffChunk => !!c).map(chip)}</div>;
                        }
                        return (
                          <details className="mt-2 text-[12px] text-slate-500">
                            <summary className="cursor-pointer select-none hover:text-ws-accent">답에 인용한 문서가 없습니다 · 찾아본 문서 {t.chunks.length}개 보기</summary>
                            <div className="mt-2 flex flex-wrap gap-1.5">{t.chunks.map(chip)}</div>
                          </details>
                        );
                      })()}
                      {t.unverified.length > 0 && <p className="mt-2 text-[12px] text-amber-700">{NUMBER_CHECK_NOTE(t.unverified)}</p>}
                      {t.weekdayNote && <p className="mt-1 text-[12px] text-amber-700">{t.weekdayNote}</p>}
                      <div className="mt-2 flex flex-wrap gap-3 text-[12px] text-slate-500">
                        <button type="button" onClick={() => void copy(i, t)} className="hover:text-ws-accent">{copied === i ? '복사했습니다' : copied === -1 ? '복사하지 못했습니다' : '복사'}</button>
                        {isLast && !busy && <button type="button" onClick={() => void ask(t.question, 'retry')} className="hover:text-ws-accent">↻ 다시 받기</button>}
                        {isLast && !busy && <button type="button" onClick={editLast} className="hover:text-ws-accent">질문 고쳐 묻기</button>}
                      </div>
                    </>
                  )}
                  {/* 답이 문서를 하나도 인용하지 못했으면 담당자에게 남길 수 있다 — 눌러야 저장된다 */}
                  {!t.failed && isLast && !busy && key && handoff && handoff.at === t.at && citedNumbers(t.answer, t.chunks).length === 0 && (
                    <StaffHandoff key={handoff.logId} staffKey={key} logId={handoff.logId} question={t.question} />
                  )}
                  {!t.failed && isLast && !busy && followUps && followUps.at === t.at && (
                    <FollowUpChips questions={followUps.questions} onPick={(q) => setDraft((cur) => fillFollowUp(cur, q))} />
                  )}
                  {t.failed && isLast && !busy && <button type="button" onClick={() => void ask(t.question, 'retry')} className="mt-2 text-[12px] text-slate-500 hover:text-ws-accent">↻ 다시 보내기</button>}
                </div>
              </div>
            );
          })}
          {pending && (
            <div className="mx-auto max-w-3xl space-y-2">
              <p className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-ws-accent px-4 py-2.5 text-[14px] text-white">{pending.question}</p>
              <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-[#E7E9F1] bg-white px-4 py-3 text-[14px] leading-6">
                {pending.error ? <p role="alert" className="text-red-700">{pending.error}</p> : <p className="whitespace-pre-line">{pending.answer || '근거를 찾고 있습니다…'}</p>}
              </div>
            </div>
          )}
          <div ref={bottom} />
        </section>

        <form className="border-t border-slate-200 bg-white px-4 py-3" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
          {saveFailed && <p role="status" className="mb-2 text-[12px] text-amber-700">이 브라우저에 대화를 저장하지 못했습니다 — 이 화면을 닫으면 대화가 사라집니다.</p>}
          {config.agents.length > 1 && (
            <div role="radiogroup" aria-label="묻는 비서" className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-slate-600">묻는 비서</span>
              {config.agents.map((a) => {
                const on = a.id === agentId;
                return (
                  <button
                    key={a.id} type="button" role="radio" aria-checked={on} disabled={busy}
                    onClick={() => setAgentId(a.id)}
                    className={`rounded-full border px-3 py-1 text-[13px] font-medium transition disabled:opacity-50 ${on ? 'border-ws-accent bg-ws-accent text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-ws-accent'}`}
                  >
                    {a.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !isImeComposing(e)) {
                  e.preventDefault();
                  void ask(draft);
                }
              }}
              rows={2}
              maxLength={STAFF_ASK_QUESTION_MAX}
              placeholder={busy ? '답을 받는 중입니다…' : `${config.agents.length > 1 ? `${agentName(agentId)}에게 ` : ''}질문을 입력하세요 (Shift+Enter 줄바꿈)`}
              className="min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-[14px] focus:border-ws-accent focus:outline-none"
            />
            <button type="submit" disabled={busy || !draft.trim() || !agentId} className="rounded-xl bg-ws-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40">보내기</button>
          </div>
          <p className="mx-auto mt-2 max-w-3xl text-[11px] text-slate-400">{STAFF_ASK_DEVICE_NOTICE}</p>
        </form>
      </main>

      <SourcePanel source={source} onClose={() => setSource(null)} docAccess={docAccess} />
    </div>
  );
}
