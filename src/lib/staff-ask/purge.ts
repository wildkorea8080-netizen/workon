// src/lib/staff-ask/purge.ts
// 직원 바로 묻기 기록 30일 보관(0143) — 5분 실행기가 지난 줄을 지운다. 던지지 않고 실패는 운영 기록에
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logSystem } from '@/lib/logger';
import { STAFF_ASK_LOG_DAYS } from './spec';

export async function purgeStaffAskLogs(now: number = Date.now()): Promise<{ deleted: number } | null> {
  const cutoff = new Date(now - STAFF_ASK_LOG_DAYS * 24 * 60 * 60 * 1000).toISOString();
  // 직원이 남긴 질문(0145)도 같은 기간 뒤 지운다 — 기록 지우기보다 먼저(그쪽이 실패해도 지워지게)
  const handoffs = await supabaseAdmin.from('staff_ask_handoffs').delete({ count: 'exact' }).lt('created_at', cutoff);
  if (handoffs.error) {
    await logSystem({ level: 'warning', category: 'database', message: '지난 직원이 남긴 질문을 지우지 못했습니다', details: { code: handoffs.error.code ?? 'error' } });
  }
  const { count, error } = await supabaseAdmin.from('staff_ask_logs').delete({ count: 'exact' }).lt('created_at', cutoff);
  if (error) {
    await logSystem({ level: 'warning', category: 'database', message: '지난 직원 바로 묻기 기록을 지우지 못했습니다', details: { code: error.code ?? 'error' } });
    return null;
  }
  return { deleted: count ?? 0 };
}
