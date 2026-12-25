// src/lib/conversation-retention.ts
// 대화 보관 기간(2026-12-25, 0147) — 기관이 켰을 때만, 마지막으로 쓴 지 정한 기간이 지난 대화를 5분 실행기가 지운다.
//
// - 지우는 범위는 직원이 직접 지울 때와 같다: 만든 파일·첨부(저장소) → 메시지 → 대화. 사용 기록·감사 기록은 남는다.
// - `conversations.updated_at`은 새 메시지가 와도 바뀌지 않을 수 있다(이름을 바꿀 때만 쓴다). 그래서 지우기 전에
//   마지막 메시지 시각을 직접 보고, 최근 메시지가 있으면 지우지 않고 그 칸을 맞춘다(다음 차례에 다시 고르지 않게).
// - 고정한 대화도 지운다(사용자 결정 — 예외를 두면 '보관 기간이 지켜진다'고 답할 수 없다).
// - 던지지 않는다. 실패는 운영 기록에.

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logSystem } from '@/lib/logger';
import { logSecurityEvent } from '@/lib/security-log';
import { deleteConversationFiles } from '@/lib/generated-files';
import { deleteConversationAttachments } from '@/lib/attachments/store';
import { retentionCutoff } from '@/lib/conversation-retention-spec';
import { isStoppedOrgStatus } from '@/lib/org-status';

/** 한 번(5분)에 지우는 대화 수 — 대화마다 저장소를 지우므로 작게 */
export const RETENTION_BATCH = 20;
const RETENTION_BUDGET_MS = 40_000;

export interface RetentionDeps {
  /** 켠 기관들. 못 읽으면 던진다 */
  listPolicies(): Promise<{ organizationId: string; days: number | null; since: string | null }[]>;
  /** 그 기관에서 마지막으로 쓴 때가 cutoff보다 앞인 대화 id — 오래된 것부터 */
  listExpired(organizationId: string, cutoff: string, limit: number): Promise<string[]>;
  /** 그 대화의 마지막 메시지 시각(없으면 null). 못 읽으면 던진다 */
  lastMessageAt(conversationId: string): Promise<string | null>;
  /** 마지막으로 쓴 때 칸을 마지막 메시지 시각으로 맞춘다 */
  touch(conversationId: string, at: string): Promise<void>;
  /** 대화를 지운다. 지웠으면 true */
  remove(conversationId: string, cutoff: string): Promise<boolean>;
  /** 기관마다 지운 수를 남긴다(감사) */
  record(organizationId: string, count: number, days: number): Promise<void>;
  now(): number;
}

export async function purgeExpiredConversations(
  deps: RetentionDeps,
  opts: { limit?: number; budgetMs?: number } = {}
): Promise<{ deleted: number; kept: number; failed: number } | null> {
  const limit = opts.limit ?? RETENTION_BATCH;
  const budget = opts.budgetMs ?? RETENTION_BUDGET_MS;
  const started = Date.now();
  const out = { deleted: 0, kept: 0, failed: 0 };
  try {
    for (const policy of await deps.listPolicies()) {
      const cutoff = retentionCutoff(policy, deps.now());
      const left = limit - out.deleted;
      if (!cutoff || !policy.days || left <= 0) continue;
      let count = 0;
      // 넉넉히 읽는다 — 계속 실패하는 대화가 맨 앞(가장 오래된 것)에 남아도 뒤의 대화를 지울 수 있게
      for (const id of await deps.listExpired(policy.organizationId, cutoff, left * 3)) {
        if (Date.now() - started > budget || count >= left) break;
        try {
          const last = await deps.lastMessageAt(id);
          if (last && Date.parse(last) >= Date.parse(cutoff)) {
            await deps.touch(id, last);
            out.kept += 1;
          } else if (await deps.remove(id, cutoff)) {
            out.deleted += 1;
            count += 1;
          } else {
            out.failed += 1;
          }
        } catch {
          out.failed += 1;
        }
      }
      if (count > 0) await deps.record(policy.organizationId, count, policy.days).catch(() => undefined);
    }
  } catch (err) {
    await logSystem({ level: 'warning', category: 'database', message: '대화 보관 기간 지우기를 하지 못했습니다', details: { code: (err as { code?: string })?.code ?? 'error' } });
    return null;
  }
  if (out.failed > 0) {
    await logSystem({ level: 'warning', category: 'database', message: '보관 기간이 지난 대화 일부를 지우지 못했습니다', details: { failed: out.failed, deleted: out.deleted } });
  }
  return out;
}

export function retentionDeps(): RetentionDeps {
  return {
    async listPolicies() {
      const { data, error } = await supabaseAdmin
        .from('organizations')
        .select('id, status, conversation_retention_days, conversation_retention_since')
        .not('conversation_retention_days', 'is', null);
      if (error) throw error;
      // 정지·종료한 기관은 건너뛴다 — 직원이 들어와 내용을 받아 둘 수 없는 동안 지우지 않는다
      return ((data ?? []) as { id: string; status: string | null; conversation_retention_days: number | null; conversation_retention_since: string | null }[])
        .filter((o) => !isStoppedOrgStatus(o.status))
        .map((o) => ({ organizationId: o.id, days: o.conversation_retention_days, since: o.conversation_retention_since }));
    },
    async listExpired(organizationId, cutoff, limit) {
      // 대화의 부서로 기관을 가른다(부서 → 기관은 NOT NULL). 다른 기관의 대화는 고르지 않는다
      const { data, error } = await supabaseAdmin
        .from('conversations')
        .select('id, departments!inner(organization_id)')
        .eq('departments.organization_id', organizationId)
        .lt('updated_at', cutoff)
        .order('updated_at', { ascending: true })
        .limit(limit);
      if (error) throw error;
      return ((data ?? []) as { id: string }[]).map((c) => c.id);
    },
    async lastMessageAt(conversationId) {
      const { data, error } = await supabaseAdmin
        .from('messages')
        .select('created_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as { created_at?: string } | null)?.created_at ?? null;
    },
    async touch(conversationId, at) {
      const { error } = await supabaseAdmin.from('conversations').update({ updated_at: at }).eq('id', conversationId).lt('updated_at', at);
      if (error) throw error;
    },
    async remove(conversationId, cutoff) {
      // 지우기 직전에 다시 본다 — 그 사이 쓰인 대화(질문을 보내면 대화 준비가 이 칸을 지금으로 올린다)의 파일을 지우지 않게
      const still = await supabaseAdmin.from('conversations').select('id').eq('id', conversationId).lt('updated_at', cutoff).maybeSingle();
      if (still.error || !still.data) return false;
      // DB 연쇄 삭제는 저장소를 지우지 않는다 — 만든 파일·첨부를 먼저(직원이 직접 지울 때와 같은 순서)
      await deleteConversationFiles(conversationId);
      await deleteConversationAttachments(conversationId);
      const messages = await supabaseAdmin.from('messages').delete().eq('conversation_id', conversationId);
      if (messages.error) return false;
      const { error, count } = await supabaseAdmin.from('conversations').delete({ count: 'exact' }).eq('id', conversationId).lt('updated_at', cutoff);
      return !error && (count ?? 0) > 0;
    },
    async record(organizationId, count, days) {
      // 감사 화면은 부서로 거른다 — 기관의 최상위 부서(먼저 만든 것)에 남긴다. 대화 제목·내용·주인은 싣지 않는다
      const { data } = await supabaseAdmin
        .from('departments').select('id').eq('organization_id', organizationId).is('parent_id', null)
        .order('created_at', { ascending: true }).limit(1).maybeSingle();
      await logSecurityEvent((data as { id?: string } | null)?.id ?? null, null, 'conversations_auto_deleted', { count, days }, 'low');
    },
    now: () => Date.now(),
  };
}
