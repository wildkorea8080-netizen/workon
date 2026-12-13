// src/lib/assistant/persist.ts
import type { WeekdayMismatch } from '@/lib/weekday-check';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { estimateCostUsd, estimateCostKrw } from '@/lib/models';
import { reportUsageLogFailure } from '@/lib/usage-log-failure';
import type { LlmUsage } from '@/lib/llm/types';
import type { ToolSource } from '@/lib/connectors';
import type { GeneratedFileRef } from '@/lib/capabilities/types';
import type { RetrievedChunk } from '@/lib/db';
import type { NodaVerifyResult } from '@/lib/noda';

export interface MessageRowInput {
  appSteps?: import('@/lib/apps/pipeline').AppStepRecord[];
  appInputs?: Record<string, string>;
  appResumeFrom?: string;
  /** 시험 판으로 실행한 턴(0053) — 그 시험 판의 저장 시각. 답변 행·사용 기록에 남긴다 */
  appDraftSavedAt?: string;
  /** 긴 첨부를 나눠 읽은 턴 — 조각 수와 원문 글자 수(추린 글·원문은 남기지 않는다) */
  appMaterial?: { pieces: number; chars: number };
  /** 문서함에서 고른 문서 — id·이름만(원문·경로 없음). 답변 행에만 */
  appDocuments?: { id: string; title: string }[];
  conversationId: string;
  userId: string;
  userContent: string;
  assistantText: string;
  chunks: RetrievedChunk[];
  links: ToolSource[];
  files: GeneratedFileRef[];
  /** 이번 질문에 붙인 첨부. 저장소 경로는 싣지 않는다 — 화면이 이 행을 그대로 읽는다 */
  attachments: { id: string; file_name: string }[];
  agentVersion: number;
  /** 숫자 확인 결과. 확인되지 않은 숫자가 있을 때만 답변 행에 싣는다 */
  numberCheck?: NumberCheck | null;
  /** 날짜와 맞지 않는 요일(2026-12-13). 있을 때만 답변 행에 `weekday_check`로 싣는다 */
  weekdayCheck?: WeekdayMismatch[];
  /** 참고 문서 없이 답한 턴. 참일 때만 답변 행에 `documents_skipped: true`를 싣는다(지난 대화에서도 표시) */
  documentsSkipped: boolean;
  /** '문서 좁히기'로 고른 태그 — 있을 때만 답변 행에 `doc_tags`(지난 대화에서도 표시, 2026-11-23) */
  docTags?: string[];
  /** 적용 기준일 — 있을 때만 답변 행에 `basis_date`(2026-11-26) */
  basisDate?: string;
  /** NODA 답변 검증 결과(감사 기록, 판정 R1). 검증을 부르고 결과를 받은 턴만 답변 행에 `verify`로 싣는다 */
  verify?: NodaVerifyResult | null;
  /** 직원이 답을 도중에 멈췄다(2026-11-28) — 참일 때만 답변 행에 `stopped: true`(지난 대화에서도 표시) */
  stopped?: boolean;
  /** 앞 대화가 길어 AI가 보지 않은 메시지 수(2026-12-01) — 있을 때만 답변 행에 `history_dropped` */
  historyDropped?: number;
  /** 두 행의 id를 미리 정한다(2026-11-05) — 화면이 방금 받은 답변을 평가할 수 있게 `done`에 답변 id를 싣는다. 주면 두 행 모두에 넣는다(키 집합 같음) */
  messageIds?: { user: string; assistant: string };
}

/** 답변 숫자 중 이번 턴에 도구가 보여 준 값에서 못 찾은 것(설계 5.4) */
export interface NumberCheck {
  unverified: string[];
  /** 답변 근거에는 없었지만 문서를 다시 찾아 그 숫자가 든 근거를 찾은 것(2026-11-08) — 숫자와 출처 글 */
  rechecked?: { value: string; source: string }[];
}

export function dedupeLinks(links: ToolSource[]): ToolSource[] {
  return links.filter((link, index, all) => all.findIndex((other) => other.url === link.url) === index);
}

/** 답변 행에 싣는 근거 조각 꼴 — 답변 행과 '근거로 고쳐 쓴 답'(2026-11-08)이 같은 꼴로 저장한다 */
export function toStoredChunk(c: RetrievedChunk): Record<string, unknown> {
  return {
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    chunkIndex: c.chunkIndex,
    similarity: c.similarity,
    // 근거 창(2026-10-23) — 답변 속 [n]과 잇는 번호, 창에 보일 원문(근거마다 최대 2,000자). 없으면 JSON에서 빠진다
    n: c.n,
    ...(c.text ? { text: c.text } : {}),
    // NODA 근거의 위치(S4-a). 옛 조각에는 없어 JSON에서 빠진다
    page: c.page,
    cellRange: c.cellRange,
    section: c.section,
    ocr: c.ocr,
    // 공통 자료실 조각(S5) — 화면이 '[공통]'과 기준 연도를 보인다. 비서 조각에는 없어 JSON에서 빠진다
    scope: c.scope,
    editionYear: c.editionYear,
    // 비서 문서의 시행일(0055) — 어느 판을 근거로 답했는지. 없으면 JSON에서 빠진다
    effectiveFrom: c.effectiveFrom,
  };
}

/**
 * 메시지 두 행. **키 집합이 같아야 한다.**
 *
 * PostgREST는 배치 삽입 시 모든 행의 칸을 합집합으로 맞추고 빠진 행에는
 * 명시적 NULL을 넣는다. 기본값이 우회되어 NOT NULL 칸이면 두 행이 함께
 * 실패한다. 실제로 사용자 행에 source_references가 빠져 대화가 한 건도
 * 저장되지 않았다.
 */
export function buildMessageRows(input: MessageRowInput): Record<string, unknown>[] {
  return [
    {
      ...(input.messageIds ? { id: input.messageIds.user } : {}),
      conversation_id: input.conversationId,
      user_id: input.userId,
      role: 'user',
      content: input.userContent,
      // 칸은 하나(source_references)라 첨부가 있든 없든 두 행의 키 집합은 같다
      source_references: input.attachments.length
        ? { attachments: input.attachments.map((a) => ({ id: a.id, file_name: a.file_name })) }
        : {},
      agent_version: input.agentVersion,
    },
    {
      ...(input.messageIds ? { id: input.messageIds.assistant } : {}),
      conversation_id: input.conversationId,
      user_id: null,
      role: 'assistant',
      content: input.assistantText,
      source_references: {
        ...(input.appSteps?.length ? { app_steps: input.appSteps } : {}),
        ...(input.appSteps?.length && input.appInputs ? { app_inputs: input.appInputs } : {}),
        ...(input.appResumeFrom ? { app_resume_from: input.appResumeFrom } : {}),
        ...(input.appDraftSavedAt ? { app_draft: { saved_at: input.appDraftSavedAt } } : {}),
        ...(input.appMaterial ? { app_material: input.appMaterial } : {}),
        ...(input.appDocuments?.length ? { app_documents: input.appDocuments } : {}),
        chunks: input.chunks.map(toStoredChunk),
        links: dedupeLinks(input.links),
        files: input.files,
        // source_references 안의 키라 두 행의 칸 집합은 그대로다. 없으면 키를 두지 않는다
        ...(input.numberCheck && (input.numberCheck.unverified.length || input.numberCheck.rechecked?.length)
          ? { number_check: { unverified: input.numberCheck.unverified, ...(input.numberCheck.rechecked?.length ? { rechecked: input.numberCheck.rechecked } : {}) } }
          : {}),
        ...(input.weekdayCheck?.length ? { weekday_check: { mismatches: input.weekdayCheck } } : {}),
        ...(input.documentsSkipped ? { documents_skipped: true } : {}),
        ...(input.stopped ? { stopped: true } : {}),
        ...(input.historyDropped ? { history_dropped: input.historyDropped } : {}),
        ...(input.docTags?.length ? { doc_tags: input.docTags } : {}),
        ...(input.basisDate ? { basis_date: input.basisDate } : {}),
        ...(input.verify
          ? {
              verify: {
                grounded: input.verify.grounded,
                unsupported_numbers: input.verify.unsupported_numbers,
                unknown_refs: input.verify.unknown_refs,
              },
            }
          : {}),
      },
      agent_version: input.agentVersion,
    },
  ];
}

export async function saveMessages(rows: Record<string, unknown>[]): Promise<string | null> {
  const { error } = await supabaseAdmin.from('messages').insert(rows);
  if (error) {
    console.error('[assistant] 메시지 저장 오류:', error);
    return error.message;
  }
  return null;
}

/** 모델이 다르면 단가가 다르다. 모델별로 한 행씩 남긴다. */
export function mergeUsageByModel(usages: LlmUsage[]): LlmUsage[] {
  const byModel = new Map<string, LlmUsage>();
  for (const u of usages) {
    const prev = byModel.get(u.model);
    byModel.set(
      u.model,
      prev
        ? {
          model: u.model, input_tokens: prev.input_tokens + u.input_tokens, output_tokens: prev.output_tokens + u.output_tokens,
          ...((prev.web_search_requests ?? 0) + (u.web_search_requests ?? 0) > 0 ? { web_search_requests: (prev.web_search_requests ?? 0) + (u.web_search_requests ?? 0) } : {}),
        }
        : { ...u }
    );
  }
  return [...byModel.values()];
}

/** 과금 규약(CLAUDE.md): model·토큰·기록 시점 단가로 확정한 원가 */
export function buildUsageDetails(usage: LlmUsage, extra: Record<string, unknown>): Record<string, unknown> {
  return {
    ...extra,
    model: usage.model,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    // 웹 검색(2026-11-26) — 원가에 회당 값이 들어간다(금액 한도·예산 판정이 함께 센다)
    ...(usage.web_search_requests ? { web_search_requests: usage.web_search_requests } : {}),
    cost_usd: estimateCostUsd(usage, usage.model),
    cost_krw: estimateCostKrw(usage, usage.model),
  };
}

export async function writeUsageLog(row: {
  departmentId: string;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, unknown>;
}): Promise<void> {
  // organization_id는 트리거(0012/0022)가 department_id로부터 채운다
  const { error } = await supabaseAdmin.from('usage_logs').insert({
    department_id: row.departmentId,
    user_id: row.userId,
    action: row.action,
    resource_type: row.resourceType,
    resource_id: row.resourceId,
    details: row.details,
  });
  // 실패는 운영 기록(critical·payment)에 — 사용 기록이 빠지면 청구·한도에서 조용히 빠진다(2026-11-17)
  if (error) await reportUsageLogFailure({ departmentId: row.departmentId, action: row.action, details: row.details }, error.code ?? 'error');
}
