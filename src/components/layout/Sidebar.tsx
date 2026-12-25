'use client';

import { bulkAskText, bulkResultText, deleteMany, MAX_BULK_DELETE, toggleChoice } from '@/lib/conversation-bulk';
import { appendConversationPage, conversationPageUrl, LOAD_MORE_FAILED, LOAD_MORE_LABEL, mayHaveMore } from '@/lib/conversation-page';
import { setPendingJump } from '@/lib/chat-jump';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { isImeComposing } from '@/lib/ime';
import { MAX_CONVERSATION_TITLE } from '@/lib/conversation-title';
import { actionErrorText, emptyListText, fetchOkJson, requestJson, serverErrorText } from '@/lib/ok-json';
import { retentionNotice } from '@/lib/conversation-retention-spec';
import { latestGate } from '@/lib/latest-request';
import { searchActive, SEARCH_FAILED } from './conversation-search-ui';
import { splitPinned } from '@/lib/conversation-pin';

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  /** 공유 중인지. 목록에서 바로 알아야 링크 복사와 중단을 구분해 보여줄 수 있다. */
  is_shared?: boolean;
  /** 고정한 때(0139) — 있으면 목록 맨 위 '고정한 대화'에 */
  pinned_at?: string | null;
  agent?: { name: string } | null;
}

/** 지난 대화 찾기 결과(2026-11-28) — 내용에서 맞았으면 맞은 자리 앞뒤 */
type SearchHit = Conversation & { snippet?: { before: string; hit: string; after: string } | null };

interface SidebarProps {
  selectedConversationId: string | null;
  onConversationSelect: (id: string) => void;
  onNewConversation: () => void;
  refreshTrigger?: number;
  /** 업무 틀의 사이드바 안에 '최근 대화'로 넣을 때 — 새 대화 단추·아래 프로필 없이 목록만(새 대화는 틀이 머리에 둔다) */
  embedded?: boolean;
}

const AGENT_COLORS = [
  'bg-indigo-500', 'bg-violet-500', 'bg-blue-500',
  'bg-teal-500', 'bg-emerald-500', 'bg-pink-500',
];

function agentColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffff;
  return AGENT_COLORS[Math.abs(h) % AGENT_COLORS.length];
}

type DateGroup = '오늘' | '어제' | '이번 주' | '이전';

function getDateGroup(dateStr: string): DateGroup {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 3_600_000;
  if (diff < 24) return '오늘';
  if (diff < 48) return '어제';
  if (diff < 168) return '이번 주';
  return '이전';
}

const GROUP_ORDER: DateGroup[] = ['오늘', '어제', '이번 주', '이전'];

export default function Sidebar({
  selectedConversationId,
  onConversationSelect,
  onNewConversation,
  refreshTrigger,
  embedded = false,
}: SidebarProps) {
  const { data: session } = useSession();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  // 목록을 못 읽은 것 — '대화가 없습니다'와 가른다(2026-11-20). 앞서 읽은 목록은 그대로 둔다
  const [unread, setUnread] = useState(false);
  // 기관이 대화 보관 기간(0147)을 켰으면 그 안내 — 못 읽으면 보이지 않는다(안내일 뿐 지우기는 서버가 한다)
  const [retentionDays, setRetentionDays] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    fetchOkJson<{ data?: { days?: number | null } }>('/api/my/conversation-retention').then((r) => { if (active) setRetentionDays(r?.data?.days ?? null); });
    return () => { active = false; };
  }, []);
  const [searchTerm, setSearchTerm] = useState('');
  // 두 글자 이상이면 내 모든 대화의 제목·내용을 서버에서 찾는다(2026-11-28) — null = 아직 결과 없음
  const [searchHits, setSearchHits] = useState<SearchHit[] | null>(null);
  const [searchFailed, setSearchFailed] = useState<string | null>(null);
  const searchGate = useRef(latestGate());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }, []);

  // 더 보기(2026-12-01, `conversation-page.ts`) — 다음 쪽이 있을 수 있는지·읽는 중·못 읽음
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const pageGate = useRef(latestGate());

  const load = useCallback(async () => {
    // 처음부터 다시 읽으면 읽는 중이던 다음 쪽은 버린다
    pageGate.current.begin();
    setLoadingMore(false);
    setMoreFailed(false);
    const result = await fetchOkJson<{ data?: Conversation[] }>(conversationPageUrl(0));
    setUnread(!result);
    if (result) {
      setConversations(result.data ?? []);
      setHasMore(mayHaveMore((result.data ?? []).length));
    }
    setLoading(false);
  }, []);

  const loadMore = async () => {
    if (loadingMore) return;
    const ticket = pageGate.current.begin();
    setLoadingMore(true);
    setMoreFailed(false);
    const result = await fetchOkJson<{ data?: Conversation[] }>(conversationPageUrl(conversations.length));
    if (!pageGate.current.isLatest(ticket)) return;
    setLoadingMore(false);
    if (!result) { setMoreFailed(true); return; }
    const page = result.data ?? [];
    setConversations(prev => appendConversationPage(prev, page));
    setHasMore(mayHaveMore(page.length));
  };

  useEffect(() => { load(); }, [load, refreshTrigger]);

  // 목록과 찾기 결과를 함께 고친다(지우기·이름 바꾸기·공유) — 찾기 결과에만 있는 대화도 바로 바뀌게
  const patchLists = useCallback((fn: (prev: Conversation[]) => Conversation[]) => {
    setConversations(fn);
    setSearchHits(prev => (prev ? (fn(prev) as SearchHit[]) : prev));
  }, []);

  useEffect(() => {
    const term = searchTerm;
    const ticket = searchGate.current.begin();
    setSearchFailed(null);
    if (!searchActive(term)) { setSearchHits(null); return; }
    setSearchHits(null);
    // 치는 동안 매번 묻지 않게 잠깐 기다리고, 늦게 온 앞 찾기의 결과는 버린다
    const timer = setTimeout(async () => {
      const result = await fetchOkJson<{ data?: SearchHit[] }>(`/api/conversations?q=${encodeURIComponent(term.trim())}`);
      if (!searchGate.current.isLatest(ticket)) return;
      if (!result) { setSearchFailed(SEARCH_FAILED); return; }
      setSearchHits(result.data ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, refreshTrigger]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('이 대화를 삭제하시겠습니까?')) return;
    try {
      // 서버가 지운 것을 확인한 뒤에만 목록에서 뺀다 — 예전엔 실패해도 사라져 지운 줄 알았다(2026-11-19)
      const res = await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.ok) {
        alert(result?.error?.message || '삭제에 실패했습니다.');
        return;
      }
      patchLists(prev => prev.filter(c => c.id !== id));
      if (selectedConversationId === id) onNewConversation();
    } catch {
      alert('삭제에 실패했습니다.');
    }
  };

  // 여러 개 지우기(2026-12-01, `conversation-bulk.ts`) — 고르는 중·고른 대화·지울지 묻는 중·지우는 중(진행)·못 지움
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [bulkAsk, setBulkAsk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const endChoosing = () => { setChoosing(false); setChosen(new Set()); setBulkAsk(false); setBulkError(null); };
  const runBulkDelete = async () => {
    const ids = [...chosen];
    if (ids.length === 0 || bulkProgress) return;
    setBulkAsk(false);
    setBulkError(null);
    const { deleted, failed } = await deleteMany(
      ids,
      async (id) => {
        const r = await requestJson(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
        return r.ok;
      },
      (done, total) => setBulkProgress(`지우는 중 ${done}/${total}`),
    );
    setBulkProgress(null);
    // 서버가 지운 것만 목록에서 뺀다 — 못 지운 것은 고른 채로 남겨 다시 누를 수 있게
    const gone = new Set(deleted);
    patchLists(prev => prev.filter(c => !gone.has(c.id)));
    if (selectedConversationId && gone.has(selectedConversationId)) onNewConversation();
    const message = bulkResultText(deleted.length, failed.length);
    if (message) {
      setChosen(new Set(failed));
      setBulkError(message);
      return;
    }
    endChoosing();
    showToast(`대화 ${deleted.length}개를 지웠습니다.`);
  };

  // 대화 고정(2026-11-30) — 서버가 바꾼 뒤에만 목록을 고친다
  const handleTogglePin = async (c: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    const pinned = !c.pinned_at;
    try {
      const res = await fetch(`/api/conversations/${c.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.ok) {
        showToast(serverErrorText(result, pinned ? '고정하지 못했습니다.' : '고정을 풀지 못했습니다.'));
        return;
      }
      const at: string | null = typeof result.data?.pinned_at === 'string' ? result.data.pinned_at : null;
      patchLists(prev => prev.map(x => x.id === c.id ? { ...x, pinned_at: at } : x));
    } catch {
      showToast(pinned ? '고정하지 못했습니다.' : '고정을 풀지 못했습니다.');
    }
  };

  const startRename = (c: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(c.id);
    setRenameValue(c.title);
  };

  const submitRename = async (id: string) => {
    if (!renameValue.trim()) { setRenamingId(null); return; }
    try {
      // 서버가 저장한 이름으로만 바꾼다 — 예전엔 실패해도 화면에서만 바뀌어 다시 열면 옛 이름이었다(2026-11-19)
      const res = await fetch(`/api/conversations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: renameValue.trim() }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.ok || typeof result.data?.title !== 'string') {
        showToast(result?.error?.message || '이름을 바꾸지 못했습니다.');
        return;
      }
      const saved: string = result.data.title;
      patchLists(prev => prev.map(c => c.id === id ? { ...c, title: saved } : c));
    } catch {
      showToast('이름을 바꾸지 못했습니다.');
    } finally {
      setRenamingId(null);
    }
  };

  const handleShare = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/conversations/${id}/share`, { method: 'POST' });
      const result = await res.json().catch(() => null);
      // 서버 안내(기관이 공개 링크를 막았다 등)를 그대로 — 없으면 아래 정해 둔 글(0098, 2026-11-23)
      if (!res.ok || !result?.ok) throw new Error(serverErrorText(result, '공유 링크 생성에 실패했습니다.'));
      await navigator.clipboard.writeText(result.data.shareUrl);
      patchLists(prev =>
        prev.map(c => (c.id === id ? { ...c, is_shared: true } : c))
      );
      // 링크에는 지금까지의 대화만 보인다 — 이후 대화는 다시 눌러야 보인다(서버가 공유한 때까지로 자른다)
      showToast(result.data.updated
        ? '🔗 링크가 복사됐습니다 — 지금까지의 대화로 갱신했습니다'
        : '🔗 링크가 복사됐습니다 — 지금까지의 대화만 보입니다');
    } catch (err) {
      showToast(actionErrorText(err, '공유 링크 생성에 실패했습니다.'));
    }
  };

  /**
   * 공유 중단.
   *
   * 되묻는다. 중단하면 주소가 버려져 예전에 링크를 받아 둔 사람도 다시 볼 수
   * 없게 되는데, 실수로 눌렀을 때 되돌릴 방법이 없다. 다시 공유하면 **다른**
   * 주소가 나가므로 이미 배포한 링크를 되살릴 수 없다.
   */
  const handleUnshare = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const msg =
      '공유를 중단하면 지금 링크는 더 이상 열리지 않습니다. 다시 공유하면 새 주소가 만들어집니다. 중단할까요?';
    if (!confirm(msg)) {
      return;
    }
    try {
      const res = await fetch(`/api/conversations/${id}/share`, { method: 'DELETE' });
      const result = await res.json();
      if (!result.ok) throw new Error(result.error?.message);
      patchLists(prev =>
        prev.map(c => (c.id === id ? { ...c, is_shared: false } : c))
      );
      showToast('공유를 중단했습니다.');
    } catch {
      showToast('공유 중단에 실패했습니다.');
    }
  };

  const serverSearch = searchActive(searchTerm);
  // 한 글자는 읽어 둔 목록의 제목만 거르고, 두 글자부터는 서버가 찾은 결과(내용 포함)
  const filtered: SearchHit[] = serverSearch
    ? (searchHits ?? [])
    : conversations.filter(c => c.title.toLowerCase().includes(searchTerm.toLowerCase()));

  // 고정한 대화는 맨 위에 따로, 나머지는 최근에 쓴 날로 묶는다
  const { pinned: pinnedList, rest } = splitPinned(filtered);
  const grouped = GROUP_ORDER.reduce<Record<DateGroup, Conversation[]>>(
    (acc, g) => { acc[g] = []; return acc; },
    {} as Record<DateGroup, Conversation[]>
  );
  rest.forEach(c => { grouped[getDateGroup(c.updated_at)].push(c); });
  const sections: { label: string; items: Conversation[] }[] = [
    { label: '고정한 대화', items: pinnedList },
    ...GROUP_ORDER.map(g => ({ label: g, items: grouped[g] })),
  ];

  const userName = session?.user?.name || session?.user?.email?.split('@')[0] || '사용자';
  const userInitial = userName.slice(0, 1).toUpperCase();

  const Shell = embedded ? 'div' : 'aside';
  return (
    <Shell aria-label="대화 목록" className={embedded ? 'relative flex min-h-0 flex-1 flex-col' : 'w-60 flex-shrink-0 border-r border-[#E9EBF2] bg-white flex flex-col h-full overflow-hidden relative'}>
      {/* 새 대화 버튼 */}
      {!embedded && <div className="p-3 pt-4">
        <button
          onClick={onNewConversation}
          className="w-full flex items-center justify-center gap-2 py-2.5 border border-ws-accent rounded-xl bg-white text-ws-accent-text text-sm font-semibold hover:bg-ws-accent-soft transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          새 대화
        </button>
      </div>}

      {/* 검색 */}
      <div className={embedded ? 'px-1 pb-2' : 'px-3 pb-2'}>
        <div className="relative">
          <svg className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="대화 찾기(제목·내용)..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            aria-label="대화 검색"
            className="w-full bg-[#FAFBFD] border border-[#E7E9F1] text-slate-800 placeholder-slate-400 pl-8 pr-3 py-2 rounded-lg text-xs focus:border-ws-accent-text focus:outline-none focus:ring-2 focus:ring-ws-accent-text/20"
          />
        </div>
        {retentionNotice(retentionDays) && <p className="mt-1 text-[11px] leading-snug text-amber-700">{retentionNotice(retentionDays)}</p>}
        {/* 여러 개 지우기 — 고르는 동안은 대화를 열지 않고 누르면 고른다 */}
        {!choosing ? (
          filtered.length > 0 && (
            <button type="button" onClick={() => { setChoosing(true); setBulkError(null); }} className="mt-1 text-[11px] text-slate-500 hover:text-ws-accent-text">여러 개 지우기</button>
          )
        ) : (
          <div className="mt-1 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-700">
            <p>{bulkProgress ?? `고른 대화 ${chosen.size}개${chosen.size >= MAX_BULK_DELETE ? `(한 번에 ${MAX_BULK_DELETE}개까지)` : ''}`}</p>
            {bulkAsk && <p role="alert" className="text-red-700">{bulkAskText(chosen.size)}</p>}
            {bulkError && <p role="alert" className="text-amber-700">{bulkError}</p>}
            <div className="flex gap-1">
              {bulkAsk ? (
                <button type="button" disabled={Boolean(bulkProgress)} onClick={() => void runBulkDelete()} className="rounded bg-red-600 px-2 py-0.5 text-white hover:bg-red-700 disabled:opacity-50">지우기</button>
              ) : (
                <button type="button" disabled={chosen.size === 0 || Boolean(bulkProgress)} onClick={() => setBulkAsk(true)} className="rounded border border-red-300 px-2 py-0.5 text-red-700 hover:bg-red-50 disabled:opacity-40">고른 대화 지우기</button>
              )}
              <button type="button" disabled={Boolean(bulkProgress)} onClick={endChoosing} className="rounded border border-slate-300 px-2 py-0.5 hover:bg-white disabled:opacity-40">그만두기</button>
            </div>
          </div>
        )}
      </div>

      {/* 대화 목록 */}
      <div className={`flex-1 overflow-y-auto ${embedded ? 'px-0' : 'px-2'} pb-2 space-y-3 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-200`}>
        {serverSearch && searchFailed ? (
          <p role="alert" className="text-amber-700 text-xs text-center py-6">{searchFailed}</p>
        ) : serverSearch && searchHits === null ? (
          <p role="status" className="text-slate-400 text-xs text-center py-6">찾는 중...</p>
        ) : serverSearch ? (
          filtered.length === 0 ? (
            <p className="text-slate-400 text-xs text-center py-6">제목·내용에 &lsquo;{searchTerm.trim()}&rsquo;이(가) 든 대화가 없습니다.</p>
          ) : (
            <div>
              <p className="text-[10px] font-semibold text-slate-400 tracking-widest px-1 mb-1">찾은 대화 {filtered.length}개{filtered.length >= 30 ? '(최근 30개)' : ''}</p>
              {filtered.map(c => (
                <div key={c.id}>
                  <ConvItem
                    c={c}
                    selected={selectedConversationId === c.id}
                    choosing={choosing}
                    checked={chosen.has(c.id)}
                    onSelect={choosing ? () => { setBulkAsk(false); setChosen(prev => toggleChoice(prev, c.id)); } : () => {
                      // 내용에서 찾은 대화는 열 때 찾은 자리로(2026-11-30, `chat-jump.ts`)
                      if (c.snippet) setPendingJump(c.id, searchTerm);
                      onConversationSelect(c.id);
                    }}
                    onDelete={handleDelete}
                    onShare={handleShare}
                    onUnshare={handleUnshare}
                    onTogglePin={handleTogglePin}
                    onStartRename={startRename}
                    renamingId={renamingId}
                    renameValue={renameValue}
                    onRenameChange={setRenameValue}
                    onRenameSubmit={submitRename}
                    onRenameCancel={() => setRenamingId(null)}
                  />
                  {c.snippet && (
                    <p className="-mt-0.5 mb-1 line-clamp-2 break-all px-3 text-[11px] leading-4 text-slate-500">
                      {c.snippet.before}<mark className="rounded bg-amber-100 px-0.5 text-slate-800">{c.snippet.hit}</mark>{c.snippet.after}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )
        ) : loading ? (
          <p className="text-slate-400 text-xs text-center py-6">불러오는 중...</p>
        ) : filtered.length === 0 ? (
          <p className="text-slate-400 text-xs text-center py-6">{emptyListText(unread, '대화가 없습니다.', '대화 목록을')}</p>
        ) : (
          sections.map(({ label, items }) =>
            items.length > 0 ? (
              <div key={label}>
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest px-1 mb-1">
                  {label}
                </p>
                {items.map(c => (
                  <ConvItem
                    key={c.id}
                    c={c}
                    selected={selectedConversationId === c.id}
                    choosing={choosing}
                    checked={chosen.has(c.id)}
                    onSelect={choosing ? () => { setBulkAsk(false); setChosen(prev => toggleChoice(prev, c.id)); } : () => onConversationSelect(c.id)}
                    onDelete={handleDelete}
                    onShare={handleShare}
                    onUnshare={handleUnshare}
                    onTogglePin={handleTogglePin}
                    onStartRename={startRename}
                    renamingId={renamingId}
                    renameValue={renameValue}
                    onRenameChange={setRenameValue}
                    onRenameSubmit={submitRename}
                    onRenameCancel={() => setRenamingId(null)}
                  />
                ))}
              </div>
            ) : null
          )
        )}
        {/* 이전 대화 더 보기 — 찾기 중이 아니고 다음 쪽이 있을 수 있을 때 */}
        {!serverSearch && !loading && hasMore && (
          <div className="px-1 pt-1 text-center">
            {moreFailed && <p role="alert" className="mb-1 text-[11px] text-amber-700">{LOAD_MORE_FAILED}</p>}
            <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="w-full rounded-lg border border-slate-200 py-1.5 text-xs text-slate-600 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-50">
              {loadingMore ? '불러오는 중...' : LOAD_MORE_LABEL}
            </button>
          </div>
        )}
      </div>

      {/* 하단 프로필 — 업무 틀에서는 머리 막대에 프로필이 있어 두지 않는다 */}
      {!embedded && <div className="p-3 border-t border-[#E9EBF2] flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-ws-accent-soft flex items-center justify-center text-ws-accent-text text-xs font-bold flex-shrink-0">
          {userInitial}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-slate-800 text-xs font-semibold truncate">{userName}</p>
          <p className="text-slate-400 text-[10px] truncate">{session?.user?.email}</p>
        </div>
      </div>}

      {/* 토스트 */}
      {toast && (
        <div className="absolute bottom-4 left-3 right-3 bg-[#22283D] text-white text-xs font-medium px-3 py-2.5 rounded-xl shadow-lg text-center animate-fade-in z-10">
          {toast}
        </div>
      )}
    </Shell>
  );
}

interface ConvItemProps {
  c: Conversation;
  selected: boolean;
  /** 여러 개 지우기로 고르는 중 — 손잡이 대신 고르기 칸 */
  choosing?: boolean;
  checked?: boolean;
  onSelect: () => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  onShare: (id: string, e: React.MouseEvent) => void;
  onUnshare: (id: string, e: React.MouseEvent) => void;
  onTogglePin: (c: Conversation, e: React.MouseEvent) => void;
  onStartRename: (c: Conversation, e: React.MouseEvent) => void;
  renamingId: string | null;
  renameValue: string;
  onRenameChange: (v: string) => void;
  onRenameSubmit: (id: string) => void;
  onRenameCancel: () => void;
}

function ConvItem({
  c, selected, choosing = false, checked = false, onSelect, onDelete, onShare, onUnshare, onTogglePin, onStartRename,
  renamingId, renameValue, onRenameChange, onRenameSubmit, onRenameCancel,
}: ConvItemProps) {
  const isRenaming = renamingId === c.id;
  const color = agentColor(c.agent?.name || '?');

  return (
    <div
      onClick={!isRenaming ? onSelect : undefined}
      className={`group flex items-start gap-2 px-2 py-2 rounded-lg cursor-pointer transition-colors ${
        selected ? 'bg-ws-accent-soft' : 'hover:bg-slate-50'
      }`}
    >
      {choosing ? (
        <input type="checkbox" readOnly checked={checked} aria-label={`${c.title} 고르기`} className="mt-1 h-3.5 w-3.5 flex-shrink-0 accent-red-600 pointer-events-none" />
      ) : (
      <div className={`w-6 h-6 rounded-md ${color} flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 mt-0.5`}>
        {(c.agent?.name || '?').slice(0, 1)}
      </div>
      )}

      <div className="flex-1 min-w-0">
        {isRenaming ? (
          <input
            autoFocus
            maxLength={MAX_CONVERSATION_TITLE}
            value={renameValue}
            onChange={e => onRenameChange(e.target.value)}
            onBlur={() => onRenameSubmit(c.id)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !isImeComposing(e)) onRenameSubmit(c.id);
              if (e.key === 'Escape') onRenameCancel();
            }}
            onClick={e => e.stopPropagation()}
            className="w-full bg-white border border-ws-accent-border text-slate-800 text-xs rounded px-1.5 py-0.5 focus:outline-none focus:ring-2 focus:ring-ws-accent-text/20"
          />
        ) : (
          <p className={`text-xs truncate leading-tight ${selected ? 'text-ws-accent-text font-semibold' : 'text-slate-700'}`}>
            {/* 공유 중인 대화를 목록에서 알아볼 수 있어야 한다. 마우스를 올려야
                아이콘이 보이는 구조라 표시가 없으면 공유 사실을 잊는다. */}
            {c.pinned_at && <span className="mr-1" title="고정한 대화">📌</span>}
            {c.is_shared && <span className="text-emerald-600 mr-1" title="공유 중">🔗</span>}
            {c.title}
          </p>
        )}
      </div>

      {/* 호버 액션 아이콘 — 고르는 중에는 숨긴다 */}
      {!isRenaming && !choosing && (
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
          {/* 고정 — 자주 다시 여는 대화를 목록 맨 위에(0139) */}
          <button
            onClick={e => onTogglePin(c, e)}
            className={`w-5 h-5 flex items-center justify-center rounded hover:bg-slate-100 transition-colors ${
              c.pinned_at ? 'text-ws-accent-text' : 'text-slate-400 hover:text-slate-700'
            }`}
            title={c.pinned_at ? '고정 풀기' : '맨 위에 고정'}
            aria-label={c.pinned_at ? '고정 풀기' : '맨 위에 고정'}
          >
            <svg className="w-3 h-3" fill={c.pinned_at ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
            </svg>
          </button>
          {/* 이름 변경 */}
          <button
            onClick={e => onStartRename(c, e)}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
            title="이름 변경"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </button>
          {/* 공유 중단 — 공유 중일 때만 보인다.
              한 번 공유하면 영구히 열려 있었고 되돌릴 수단이 아예 없었다. */}
          {c.is_shared && (
            <button
              onClick={e => onUnshare(c.id, e)}
              className="w-5 h-5 flex items-center justify-center rounded hover:bg-amber-50 text-amber-500 hover:text-amber-600 transition-colors"
              title="공유 중단"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
              </svg>
            </button>
          )}
          {/* 공유 */}
          <button
            onClick={e => onShare(c.id, e)}
            className={`w-5 h-5 flex items-center justify-center rounded hover:bg-slate-100 transition-colors ${
              c.is_shared ? 'text-emerald-600 hover:text-emerald-700' : 'text-slate-400 hover:text-slate-700'
            }`}
            title={c.is_shared ? '공유 중 — 링크 다시 복사(지금까지의 대화로 갱신)' : '공유 링크 복사(로그인 없이 볼 수 있는 링크 — 지금까지의 대화만)'}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
            </svg>
          </button>
          {/* 삭제 */}
          <button
            onClick={e => onDelete(c.id, e)}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors"
            title="삭제"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
