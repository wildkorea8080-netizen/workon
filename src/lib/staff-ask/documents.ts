// src/lib/staff-ask/documents.ts
// 직원 바로 묻기(0143) 근거 창의 '원본 열기'·'원문에서 보기' — 로그인 대신 열쇠로 연다.
// 열 수 있는 것: 그 기관 직원 창에 고른 비서의 문서(기관 전체 공개·지우는 중 아님 — 지난 판은 옛 답의 근거라 연다)
// 와 그 기관 유형의 공통 자료실 문서(대화와 같은 canOpenCommonOriginal). 그 밖은 null(라우트가 404). 못 읽으면 던진다
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { AGENT_ORIGINAL_COLUMNS, COMMON_ORIGINAL_COLUMNS, canOpenCommonOriginal, type AgentOriginalDoc, type CommonOriginalDoc } from '@/lib/source-original';
import type { StaffAccess } from './service';

export type StaffDocument = { storage_path: string; file_name: string; file_type: string | null };

/** 비서 문서를 직원 창에서 열 수 있는가 — 순수 판정 */
export function canOpenStaffAgentDoc(doc: AgentOriginalDoc | null, access: Pick<StaffAccess, 'org' | 'agents'>): boolean {
  if (!doc || !doc.storage_path || !doc.agent_id || doc.noda_status === 'deleting') return false;
  if (doc.organization_id !== access.org.id) return false;
  if (doc.visibility === 'department') return false;
  return access.agents.some((a) => a.id.toLowerCase() === doc.agent_id!.toLowerCase());
}

export interface StaffDocDeps {
  loadAgentDoc(id: string): Promise<AgentOriginalDoc | null>;
  loadCommonDoc(id: string): Promise<CommonOriginalDoc | null>;
}

export function staffDocDeps(): StaffDocDeps {
  return {
    async loadAgentDoc(id) {
      const { data, error } = await supabaseAdmin.from('documents').select(AGENT_ORIGINAL_COLUMNS).eq('id', id).maybeSingle();
      if (error) throw error;
      return (data ?? null) as AgentOriginalDoc | null;
    },
    async loadCommonDoc(id) {
      const { data, error } = await supabaseAdmin.from('common_documents').select(COMMON_ORIGINAL_COLUMNS).eq('id', id).maybeSingle();
      if (error) throw error;
      return (data ?? null) as CommonOriginalDoc | null;
    },
  };
}

/** 열 수 있는 문서 — 아니면 null */
export async function findStaffDocument(access: Pick<StaffAccess, 'org' | 'agents'>, id: string, common: boolean, deps: StaffDocDeps): Promise<StaffDocument | null> {
  const key = id.toLowerCase();
  if (common) {
    const doc = await deps.loadCommonDoc(key);
    return doc && canOpenCommonOriginal(doc, access.org.type) ? { storage_path: doc.storage_path!, file_name: doc.file_name, file_type: doc.file_type } : null;
  }
  const doc = await deps.loadAgentDoc(key);
  return doc && canOpenStaffAgentDoc(doc, access) ? { storage_path: doc.storage_path!, file_name: doc.file_name, file_type: doc.file_type } : null;
}
