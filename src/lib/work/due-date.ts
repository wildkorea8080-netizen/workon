// src/lib/work/due-date.ts
// 업무 작업 기한(2026-12-06) — 서버 칸(work_tasks.due_date)은 처음부터 있었지만 정하거나 보는 화면이 없었다.
// 화면·서버 공용 잎 파일(kst-time만 가져온다).

import { addKstDays, kstDay } from '@/lib/kst-time';

/** 받은 값을 기한으로 — undefined(안 바꿈)·null(지움)·YYYY-MM-DD(있는 날, 2000~2100)·'invalid' */
export function cleanDueDate(v: unknown): string | null | undefined | 'invalid' {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'invalid';
  const [y, m, d] = v.split('-').map(Number);
  if (y < 2000 || y > 2100) return 'invalid';
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return 'invalid';
  return v;
}

/** 기한까지 남은 날(한국 날짜) — 오늘이 기한이면 0, 지났으면 음수 */
export function daysUntilDue(due: string, today: string = kstDay()): number {
  return Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** 끝난(완료·보관) 작업은 기한을 따지지 않는다 */
export function dueMatters(status: string): boolean {
  return status !== 'completed' && status !== 'archived' && status !== 'approved';
}

/** 화면 표시 — '오늘까지'·'D-3'·'2일 지남', 끝난 작업은 날짜만 */
export function dueLabel(due: string, status: string, today: string = kstDay()): { text: string; tone: 'neutral' | 'soon' | 'late' } {
  if (!dueMatters(status)) return { text: due, tone: 'neutral' };
  const n = daysUntilDue(due, today);
  if (n < 0) return { text: `${due} · ${-n}일 지남`, tone: 'late' };
  if (n === 0) return { text: `${due} · 오늘까지`, tone: 'soon' };
  return { text: `${due} · D-${n}`, tone: n <= DUE_SOON_DAYS ? 'soon' : 'neutral' };
}

/** '기한이 다가온 작업'으로 알릴 날 수 — 오늘부터 이틀 뒤까지(지난 것 포함) */
export const DUE_SOON_DAYS = 2;

/** 이 날(포함)까지가 기한인 작업이 '다가옴' */
export function dueSoonUntil(today: string = kstDay()): string {
  return addKstDays(today, DUE_SOON_DAYS);
}

/** 저장된 기한을 YYYY-MM-DD로 — Supabase는 글로, 직결 DB(pg)는 그 컴퓨터 시간대의 자정 Date로 돌려준다 */
export function dueDateText(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    const p = (n: number) => String(n).padStart(2, '0');
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`;
  }
  return String(v).slice(0, 10);
}
