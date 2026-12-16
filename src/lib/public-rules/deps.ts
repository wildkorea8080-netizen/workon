// src/lib/public-rules/deps.ts
// 공개 규정 가져오기 — 실제 의존(저장소·DB·NODA 읽기·법제처). 시험은 import.ts의 ImportDeps를 가짜로 바꿔 끼운다.
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { SUPABASE_DOCUMENTS_BUCKET } from '@/lib/config';
import { pagedRows } from '@/lib/paged-select';
import { buildNewDocumentRows, checkUploadFile, documentStoragePath } from '@/lib/document-upload';
import { parseEffectiveFrom } from '@/lib/document-editions';
import { readDocument } from '@/lib/document-reading';
import { downloadLawFile, fetchRule } from './law-client';
import { importedDocOf, type ImportDeps, type ImportedDoc } from './import';
import { RULE_SOURCE_PROVIDER } from './spec';

const MIME_BY_EXT: Record<string, string> = {
  txt: 'text/plain',
  hwp: 'application/x-hwp',
  hwpx: 'application/hwp+zip',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** 이 기관에 넣은 공개 규정 문서 — 지금 판(지난 판 아님)·지우는 중 아님. 못 읽으면 던진다 */
export async function loadImportedDocs(organizationId: string): Promise<ImportedDoc[]> {
  const { data, error } = await pagedRows<{ id: string; agent_id: string | null; metadata: unknown }>((a, b, w) => supabaseAdmin
    .from('documents')
    .select('id, agent_id, metadata', w ? { count: 'exact' } : undefined)
    .eq('organization_id', organizationId)
    .eq('metadata->source->>provider', RULE_SOURCE_PROVIDER)
    .is('retired_at', null)
    .neq('noda_status', 'deleting')
    .order('id')
    .range(a, b));
  if (error) throw new Error(`documents(public-rules): ${error.message}`);
  return (data ?? []).map(importedDocOf).filter((d): d is ImportedDoc => d !== null);
}

export function publicRuleImportDeps(): ImportDeps {
  const bucket = () => supabaseAdmin.storage.from(SUPABASE_DOCUMENTS_BUCKET);
  return {
    fetchRule,
    download: (url) => downloadLawFile(url),
    importedDocs: loadImportedDocs,
    async agentDocCount(agentId) {
      const { count, error } = await supabaseAdmin.from('documents').select('id', { count: 'exact', head: true }).eq('agent_id', agentId).is('retired_at', null);
      if (error) throw new Error(`documents(count): ${error.message}`);
      return count ?? 0;
    },
    async createDocument({ actor, agentId, target, file, source, effectiveFrom, replacesId }) {
      const mimeType = file.mimeType || MIME_BY_EXT[file.ext] || 'application/octet-stream';
      const check = checkUploadFile({ fileName: file.fileName, size: file.bytes.length, mimeType });
      if (!check.ok) throw new Error(check.message);
      const id = randomUUID();
      const now = Date.now();
      const path = documentStoragePath({ departmentId: actor.departmentId, userId: actor.userId, ext: check.ext, now, id });
      const { error: uploadError } = await bucket().upload(path, file.bytes, { contentType: mimeType, upsert: false });
      if (uploadError) throw new Error('저장소에 넣지 못했습니다.');
      const effective = parseEffectiveFrom(effectiveFrom ?? null) ?? null;
      const rows = buildNewDocumentRows({
        ids: [id],
        agentIds: [agentId],
        targets: new Map([[agentId, target]]),
        departmentId: actor.departmentId,
        userId: actor.userId,
        storagePath: path,
        fileName: file.fileName,
        fileType: mimeType,
        title: file.title,
        visibility: 'organization',
        now: new Date(now),
      }).map((row) => ({ ...row, metadata: { source }, replaces_id: replacesId, effective_from: effective }));
      const { error: insertError } = await supabaseAdmin.from('documents').insert(rows);
      if (insertError) {
        const { error: removeError } = await bucket().remove([path]);
        if (removeError) console.error('[public-rules] 원본 치우기 실패', removeError.message);
        throw new Error('문서를 만들지 못했습니다.');
      }
      return id;
    },
    async startReading(documentId) {
      await readDocument(documentId);
    },
    now: () => Date.now(),
  };
}
