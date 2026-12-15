// src/lib/staff-ask/history.ts
// 직원 바로 묻기(0143) 대화 저장 — **그 PC 브라우저(localStorage)에만**. 서버는 누구의 대화인지 모른다(로그인 없음).
// 순수 함수(저장소를 인자로 받음 — 화면·시험 공용, 아무것도 가져오지 않음). 저장 실패(가득 참·사생활 모드)는 던지지 않고 false
import type { StaffChunk } from './service';

export const HISTORY_MAX_CONVERSATIONS = 50;
export const HISTORY_MAX_TURNS = 30;
export const HISTORY_MAX_DAYS = 30;
const TITLE_MAX = 40;

export type StaffTurn = {
  question: string;
  answer: string;
  agentId: string;
  chunks: StaffChunk[];
  unverified: string[];
  weekdayNote: string | null;
  at: number;
  /** 답하지 못한 질문(안내 글이 answer에) */
  failed?: boolean;
};
export type StaffConversation = { id: string; title: string; agentId: string; turns: StaffTurn[]; updatedAt: number };

/** 저장 이름 — 열쇠 SHA-256 앞부분(링크를 새로 만들면 다른 이름이 되어 섞이지 않는다) */
export const historyKey = (keyHashPrefix: string): string => `workon-staff:${keyHashPrefix}`;

const isTurn = (t: unknown): t is StaffTurn =>
  !!t && typeof t === 'object' && typeof (t as StaffTurn).question === 'string' && typeof (t as StaffTurn).answer === 'string' && typeof (t as StaffTurn).at === 'number';

function isConversation(c: unknown): c is StaffConversation {
  const v = c as StaffConversation;
  return !!v && typeof v === 'object' && typeof v.id === 'string' && typeof v.title === 'string' && typeof v.updatedAt === 'number' && Array.isArray(v.turns);
}

function trim(list: StaffConversation[], now: number): StaffConversation[] {
  return list
    .filter((c) => now - c.updatedAt <= HISTORY_MAX_DAYS * 24 * 3600_000)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, HISTORY_MAX_CONVERSATIONS)
    .map((c) => (c.turns.length > HISTORY_MAX_TURNS ? { ...c, turns: c.turns.slice(-HISTORY_MAX_TURNS) } : c));
}

export function loadHistory(store: { getItem(key: string): string | null }, key: string, now: number): StaffConversation[] {
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return trim(parsed.filter(isConversation).map((c) => ({ ...c, agentId: typeof c.agentId === 'string' ? c.agentId : '', turns: c.turns.filter(isTurn) })), now);
  } catch {
    return [];
  }
}

export function saveHistory(store: { setItem(key: string, value: string): void }, key: string, list: StaffConversation[], now: number): boolean {
  try {
    store.setItem(key, JSON.stringify(trim(list, now)));
    return true;
  } catch {
    return false;
  }
}

const newId = (now: number) => `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** 질문 하나를 대화에 더한다 — conversationId가 없거나 못 찾으면 새 대화. 더한 대화를 맨 앞으로 */
export function upsertTurn(list: StaffConversation[], conversationId: string | null, turn: StaffTurn, now: number): { list: StaffConversation[]; id: string } {
  const found = conversationId ? list.find((c) => c.id === conversationId) : undefined;
  if (found) {
    const next = { ...found, agentId: turn.agentId, turns: [...found.turns, turn], updatedAt: now };
    return { list: [next, ...list.filter((c) => c.id !== found.id)], id: found.id };
  }
  const id = newId(now);
  const title = turn.question.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
  return { list: [{ id, title, agentId: turn.agentId, turns: [turn], updatedAt: now }, ...list], id };
}

/** 대화의 마지막 질문을 바꾼다(다시 받기 — 같은 질문의 새 답으로) */
export function replaceLastTurn(list: StaffConversation[], conversationId: string, turn: StaffTurn, now: number): StaffConversation[] {
  return list.map((c) => (c.id === conversationId && c.turns.length ? { ...c, turns: [...c.turns.slice(0, -1), turn], updatedAt: now } : c));
}

/** 대화의 마지막 질문을 뺀다(질문 고쳐 묻기 — 질문은 입력창으로) */
export function dropLastTurn(list: StaffConversation[], conversationId: string, now: number): StaffConversation[] {
  return list
    .map((c) => (c.id === conversationId ? { ...c, turns: c.turns.slice(0, -1), updatedAt: now } : c))
    .filter((c) => c.turns.length > 0);
}
