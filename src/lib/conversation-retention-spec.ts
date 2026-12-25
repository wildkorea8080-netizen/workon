// src/lib/conversation-retention-spec.ts
// 대화 보관 기간(2026-12-25, 0147)의 규칙 — 아무것도 가져오지 않는 잎 파일(화면도 읽는다).

/** 고를 수 있는 기간(일) — DB CHECK와 같다 */
export const RETENTION_CHOICES = [90, 180, 365, 730, 1095] as const;
/** 켜거나 기간을 줄인 뒤 이만큼은 지우지 않는다 — 켜는 순간 오래된 대화가 한꺼번에 사라지지 않게 */
export const RETENTION_GRACE_DAYS = 7;

const DAY_MS = 86_400_000;

export type RetentionPolicy = { days: number | null; since: string | null };

export function validRetentionDays(v: unknown): v is number {
  return typeof v === 'number' && (RETENTION_CHOICES as readonly number[]).includes(v);
}

export function retentionLabel(days: number): string {
  return days % 365 === 0 ? `${days / 365}년` : `${days}일`;
}

/** 지우기를 시작하는 때(켠 때 + 7일). 꺼져 있으면 null */
export function retentionStartsAt(policy: RetentionPolicy): string | null {
  if (!policy.days || !policy.since) return null;
  const since = Date.parse(policy.since);
  return Number.isFinite(since) ? new Date(since + RETENTION_GRACE_DAYS * DAY_MS).toISOString() : null;
}

/** 이보다 앞에 마지막으로 쓴 대화를 지운다. 꺼져 있거나 아직 7일이 안 됐거나 켠 때를 못 읽으면 null(지우지 않음) */
export function retentionCutoff(policy: RetentionPolicy, nowMs: number): string | null {
  const starts = retentionStartsAt(policy);
  if (!starts || !validRetentionDays(policy.days) || nowMs <= Date.parse(starts)) return null;
  return new Date(nowMs - policy.days * DAY_MS).toISOString();
}

/** 저장할 값 — 켜거나 기간을 줄이면 그때부터 다시 7일, 늘리거나 같으면 켠 때 그대로, 끄면 둘 다 비운다 */
export function nextRetentionPolicy(before: RetentionPolicy, days: number | null, nowIso: string): RetentionPolicy {
  if (days === null) return { days: null, since: null };
  const keep = before.days !== null && before.since !== null && days >= before.days;
  return { days, since: keep ? before.since : nowIso };
}

/** 직원 대화 목록의 안내 — 꺼져 있으면 null */
export function retentionNotice(days: number | null): string | null {
  if (!validRetentionDays(days)) return null;
  return `마지막으로 쓴 지 ${retentionLabel(days)}이 지난 대화는 자동으로 지워집니다. 남길 내용은 한글 파일로 받거나 자료함에 담아 두세요.`;
}
