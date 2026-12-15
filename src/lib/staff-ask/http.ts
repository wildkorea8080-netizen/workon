// src/lib/staff-ask/http.ts
// 직원 바로 묻기(0143) 라우트 공용 — 열쇠는 머리글(x-staff-key)로만 받는다(주소 경로·쿼리에 싣지 않음)
import { NextResponse, type NextRequest } from 'next/server';
import { requestIp } from '@/lib/sign-in-throttle';
import { logSystem } from '@/lib/logger';
import { STAFF_ASK_MESSAGES, STAFF_KEY_HEADER } from './spec';
import { resolveStaffAccess, type StaffAccess } from './service';
import { staffAskDeps } from './deps';

export const NO_STORE = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } as const;

export function staffError(message: string, status: number, code?: string) {
  return NextResponse.json({ ok: false, error: { message, ...(code ? { code } : {}) } }, { status, headers: NO_STORE });
}

export const staffKeyOf = (request: NextRequest): string | null => request.headers.get(STAFF_KEY_HEADER);

/** 열쇠·IP·비서를 확인한 접근 — 거절이면 응답, 못 읽으면 503 */
export async function staffAccessOr(request: NextRequest): Promise<StaffAccess | Response> {
  try {
    const access = await resolveStaffAccess(staffKeyOf(request), requestIp(request.headers), staffAskDeps());
    return access.ok ? access : staffError(access.message, access.status, access.code);
  } catch (err) {
    await logSystem({ level: 'warning', category: 'api', message: '직원 바로 묻기 설정을 읽지 못했습니다', details: { code: (err as { code?: string })?.code ?? 'error' } });
    return staffError(STAFF_ASK_MESSAGES.unavailable, 503, 'unavailable');
  }
}
