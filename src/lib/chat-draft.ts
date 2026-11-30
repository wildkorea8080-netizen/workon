// src/lib/chat-draft.ts
// 쓰던 질문 잃지 않기(2026-11-30) — 예전엔 대화 입력창의 글이 대화에 묶이지 않아, 쓰다가 다른 대화를 열면 그 글이
// **열어 본 대화의 입력창에 그대로 남아** 엉뚱한 대화로 보내졌고, 새로 고치거나 다른 화면에 다녀오면 사라졌다.
// 대화마다(새 대화는 하나) 이 탭의 sessionStorage에 두고 그 대화를 다시 열면 되살린다.
//
// 이 탭에만 둔다(localStorage 아님) — 질문에는 개인·업무 정보가 들어 있기 쉬워 탭을 닫으면 사라지게. 열쇠에 사람 id를 넣어
// 같은 탭에서 다른 계정으로 들어와도 남의 글이 보이지 않게 한다. 아무것도 import하지 않는 잎 파일

export const DRAFT_PREFIX = 'workon:chat-draft:';
export const DRAFT_MAX_CHARS = 20000;
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const DRAFT_MAX_COUNT = 20;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

function storage(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** 이 사람의 이 대화(없으면 새 대화)의 열쇠 */
export function draftKey(userId: string, conversationId: string | null): string {
  return `${DRAFT_PREFIX}${userId}:${conversationId ?? 'new'}`;
}

function readEntry(raw: string | null): { t: string; at: number } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { t?: unknown; at?: unknown };
    return typeof parsed.t === 'string' && typeof parsed.at === 'number' ? { t: parsed.t, at: parsed.at } : null;
  } catch {
    return null;
  }
}

/** 지금 글을 둔다 — 빈 글(공백뿐)이면 지운다. 저장소를 못 쓰면 조용히 넘어간다(입력은 그대로) */
export function saveDraft(key: string, text: string, now = Date.now(), store: Store | null = storage()): void {
  if (!store) return;
  try {
    if (!text.trim()) { store.removeItem(key); return; }
    store.setItem(key, JSON.stringify({ t: text.slice(0, DRAFT_MAX_CHARS), at: now }));
  } catch {
    // 가득 찼거나 막힘 — 쓰던 글은 입력창에 그대로 있다
  }
}

/** 둔 글을 읽는다(지우지 않음). 없거나·낡았거나·꼴이 틀리면 빈 글 */
export function loadDraft(key: string, now = Date.now(), store: Store | null = storage()): string {
  if (!store) return '';
  try {
    const entry = readEntry(store.getItem(key));
    if (!entry) return '';
    if (now - entry.at > DRAFT_MAX_AGE_MS || now < entry.at) { store.removeItem(key); return ''; }
    return entry.t;
  } catch {
    return '';
  }
}

export function removeDraft(key: string, store: Store | null = storage()): void {
  try { store?.removeItem(key); } catch { /* 넘어감 */ }
}

/** 낡은 글을 지우고 최근 20개만 남긴다 — 대화를 바꿀 때 한 번 */
export function pruneDrafts(now = Date.now(), store: Store | null = storage()): void {
  if (!store) return;
  try {
    const entries: { key: string; at: number }[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (!key || !key.startsWith(DRAFT_PREFIX)) continue;
      const entry = readEntry(store.getItem(key));
      entries.push({ key, at: entry ? entry.at : -1 });
    }
    const keep = entries
      .filter((e) => e.at >= 0 && now - e.at <= DRAFT_MAX_AGE_MS && now >= e.at)
      .sort((a, b) => b.at - a.at)
      .slice(0, DRAFT_MAX_COUNT)
      .map((e) => e.key);
    for (const e of entries) if (!keep.includes(e.key)) store.removeItem(e.key);
  } catch {
    // 넘어감
  }
}

/**
 * 대화가 바뀔 때 입력창에 보일 글. 방금 만든 대화(첫 질문을 보내 id가 생긴 것)는 같은 화면이라 지금 글을 그대로 옮긴다.
 * 처음 열 때(사람 id를 막 알았을 때)는 이미 적힌 글(넘겨받은 질문 등)이 있으면 그대로, 없으면 둔 글. 그 밖(다른 대화·새 대화로 바꿈)은 그 대화에 둔 글
 */
export function draftOnSwitch(args: { hadKey: boolean; carry: boolean; current: string; stored: string }): string {
  if (args.carry) return args.current;
  if (!args.hadKey) return args.current || args.stored;
  return args.stored;
}
