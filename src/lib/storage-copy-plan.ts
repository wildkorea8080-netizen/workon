/**
 * 저장소 복사(옛 Supabase → 새 Supabase) 계획 — 순수 함수(2026-12-11, 국내 클라우드 이전).
 * `scripts/storage-copy.mjs`가 쓴다. 아무것도 import하지 않는다.
 *
 * 복사는 저장소 목록(파일마다 경로·크기·바뀐 때)을 받아, 이미 같은 '바뀐 때'로 복사한 것은 건너뛰고
 * (이어 하기 — 상태 파일), `since`를 주면 그 뒤에 바뀐 것만 고른다(전환 날 바뀐 것만 다시).
 */

/** 저장소 `list()`가 돌려주는 줄 하나(필요한 칸만). 폴더는 `id`가 null이다. */
export type StorageListEntry = {
  name: string;
  id: string | null;
  updated_at?: string | null;
  metadata?: { size?: unknown; mimetype?: unknown; cacheControl?: unknown } | null;
};

export type StoredObject = {
  path: string;
  size: number | null;
  mimetype: string | null;
  cacheControl: string | null;
  updatedAt: string | null;
};

/** 복사한 경로 → 그때의 '바뀐 때'(없으면 ''). */
export type CopyState = { copied: Record<string, string> };

export function emptyCopyState(): CopyState {
  return { copied: {} };
}

/** 상태 파일 글을 읽는다 — 꼴이 틀리면 빈 상태(처음부터). */
export function parseCopyState(text: string | null): CopyState {
  if (!text) return emptyCopyState();
  try {
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== 'object') return emptyCopyState();
    const copied = (raw as { copied?: unknown }).copied;
    if (!copied || typeof copied !== 'object' || Array.isArray(copied)) return emptyCopyState();
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(copied as Record<string, unknown>)) {
      if (typeof v === 'string') out[k] = v;
    }
    return { copied: out };
  } catch {
    return emptyCopyState();
  }
}

export function isFolderEntry(entry: StorageListEntry): boolean {
  return entry.id === null || entry.id === undefined;
}

export function joinStoragePath(prefix: string, name: string): string {
  const p = prefix.replace(/\/+$/, '');
  return p ? `${p}/${name}` : name;
}

export function toStoredObject(prefix: string, entry: StorageListEntry): StoredObject {
  const meta = entry.metadata ?? {};
  const size = typeof meta.size === 'number' && Number.isFinite(meta.size) ? meta.size : null;
  return {
    path: joinStoragePath(prefix, entry.name),
    size,
    mimetype: typeof meta.mimetype === 'string' && meta.mimetype ? meta.mimetype : null,
    cacheControl: typeof meta.cacheControl === 'string' && meta.cacheControl ? meta.cacheControl : null,
    updatedAt: typeof entry.updated_at === 'string' && entry.updated_at ? entry.updated_at : null,
  };
}

/**
 * 복사할 것을 고른다.
 * - 상태 파일에 같은 '바뀐 때'로 적힌 경로는 건너뛴다(그 뒤 바뀌었으면 다시 복사).
 * - `since`(ISO)를 주면 바뀐 때가 그 앞인 것은 건너뛴다. 바뀐 때를 모르는 것은 늘 복사한다(빠뜨리지 않게).
 */
export function objectsToCopy(list: StoredObject[], state: CopyState, since: string | null = null): StoredObject[] {
  const sinceMs = since ? Date.parse(since) : NaN;
  return list.filter((o) => {
    if (state.copied[o.path] === (o.updatedAt ?? '')) return false;
    if (Number.isFinite(sinceMs) && o.updatedAt) {
      const t = Date.parse(o.updatedAt);
      if (Number.isFinite(t) && t < sinceMs) return false;
    }
    return true;
  });
}

export function summarizeObjects(list: StoredObject[]): { count: number; bytes: number; unknownSize: number } {
  let bytes = 0;
  let unknownSize = 0;
  for (const o of list) {
    if (o.size === null) unknownSize += 1;
    else bytes += o.size;
  }
  return { count: list.length, bytes, unknownSize };
}

/** 두 Supabase 주소가 같은 곳인가 — 같은 곳으로 복사하면 거절한다. */
export function sameSupabase(a: string, b: string): boolean {
  const norm = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();
  return norm(a) === norm(b);
}

/** 크기를 사람이 읽는 꼴로(1024 단위). */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n}B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(1)}${units[i]}`;
}
