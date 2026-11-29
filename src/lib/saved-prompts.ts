// src/lib/saved-prompts.ts
// 자주 쓰는 문구(2026-11-29, 0138) — 직원 본인의 것만. 모든 읽기·쓰기가 user_id·organization_id로 다시 찾는다(관리자도 남의 것 못 봄)
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { SAVED_PROMPT_MAX, type SavedPrompt } from '@/lib/saved-prompts-spec';

type Owner = { userId: string; organizationId: string };
const COLUMNS = 'id, title, body, created_at';

/** 이름 순. 못 읽으면 던진다 */
export async function listSavedPrompts(owner: Owner, db = supabaseAdmin): Promise<SavedPrompt[]> {
  const { data, error } = await db.from('saved_prompts').select(COLUMNS)
    .eq('user_id', owner.userId).eq('organization_id', owner.organizationId)
    .order('title', { ascending: true }).limit(SAVED_PROMPT_MAX);
  if (error) throw error;
  return (data ?? []) as SavedPrompt[];
}

export type SaveOutcome = { ok: true; prompt: SavedPrompt } | { ok: false; reason: 'full' | 'duplicate' };

/** 50개가 차 있으면 'full', 같은 이름이 있으면 'duplicate'. 못 세거나 못 쓰면 던진다 */
export async function addSavedPrompt(owner: Owner, input: { title: string; body: string }, db = supabaseAdmin): Promise<SaveOutcome> {
  const { count, error: countError } = await db.from('saved_prompts').select('id', { count: 'exact', head: true }).eq('user_id', owner.userId);
  if (countError) throw countError;
  if ((count ?? 0) >= SAVED_PROMPT_MAX) return { ok: false, reason: 'full' };
  const { data, error } = await db.from('saved_prompts')
    .insert({ user_id: owner.userId, organization_id: owner.organizationId, title: input.title, body: input.body })
    .select(COLUMNS).single();
  if (error) {
    if ((error as { code?: string }).code === '23505') return { ok: false, reason: 'duplicate' };
    throw error;
  }
  return { ok: true, prompt: data as SavedPrompt };
}

/** 내 것이 아니거나 없으면 'not_found'. 못 지우면 던진다 */
export async function deleteSavedPrompt(owner: Owner, id: string, db = supabaseAdmin): Promise<'ok' | 'not_found'> {
  const { data, error } = await db.from('saved_prompts').delete()
    .eq('id', id).eq('user_id', owner.userId).eq('organization_id', owner.organizationId).select('id');
  if (error) throw error;
  return Array.isArray(data) && data.length > 0 ? 'ok' : 'not_found';
}
