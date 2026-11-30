// src/lib/chat-instructions.ts
// 내 답변 지침(2026-12-01, 0140) — 직원 본인의 것만(user_id로 다시 찾는다 — 관리자도 남의 지침은 못 본다)
import { supabaseAdmin } from '@/lib/supabaseAdmin';

/** 저장한 지침(없으면 ''). 못 읽으면 던진다 */
export async function readChatInstructions(userId: string, db = supabaseAdmin): Promise<string> {
  const { data, error } = await db.from('user_chat_instructions').select('body').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  const body = (data as { body?: unknown } | null)?.body;
  return typeof body === 'string' ? body : '';
}

/** '' 이면 지운다. 못 쓰면 던진다 */
export async function saveChatInstructions(userId: string, text: string, db = supabaseAdmin): Promise<void> {
  if (!text) {
    const { error } = await db.from('user_chat_instructions').delete().eq('user_id', userId);
    if (error) throw error;
    return;
  }
  const { error } = await db.from('user_chat_instructions')
    .upsert({ user_id: userId, body: text, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}
