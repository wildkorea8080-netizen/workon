// src/lib/chat-time.ts
// 대화의 날짜 구분선·질문 시각(2026-11-30) — 대화 화면에 언제 물은 것인지가 없어, 며칠에 걸친 대화나
// 규정이 바뀐 뒤 다시 연 대화에서 어느 답이 언제 받은 것인지 알 수 없었다(메시지 시각은 서버가 이미 보낸다).
// 날짜·시각은 한국 시간. 아무것도 import하지 않는 잎 파일
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function kstParts(at: string): Date | null {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return null;
  return new Date(t + KST_OFFSET_MS);
}

function dayKey(d: Date): string {
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

/** 질문 옆 시각 — '14:05'. 읽지 못하면 null */
export function messageTime(at: string | undefined): string | null {
  const d = at ? kstParts(at) : null;
  if (!d) return null;
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * 이 메시지 위에 날짜 구분선을 둘지 — 앞에 시각을 아는 메시지가 없거나 그와 한국 날짜가 다르면
 * '2026년 11월 30일 (월)', 아니면 null. 이 메시지 시각을 모르면 null
 */
export function dayDivider(prevAt: string | undefined, at: string | undefined): string | null {
  const d = at ? kstParts(at) : null;
  if (!d) return null;
  const p = prevAt ? kstParts(prevAt) : null;
  if (p && dayKey(p) === dayKey(d)) return null;
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`;
}

/** 앞 메시지들 중 시각을 아는 마지막 것 */
export function lastKnownTime(messages: { createdAt?: string }[], before: number): string | undefined {
  for (let i = before - 1; i >= 0; i--) if (messages[i]?.createdAt) return messages[i].createdAt;
  return undefined;
}
