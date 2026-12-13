import { verifyFaq, formatFaq } from '../workflows/faq/verify';
import { getDocumentAppPolicy, isDocumentAppTarget } from '../workflows/document-apps';
import { rewriteNumbersPreserved, translationNumbersPreserved } from '../workflows/rewrite/verify';
import { retrieveAppEvidence, storedAppEvidence } from '../app-evidence';
import { workModelOptions } from '../app-binding';
// src/lib/work/runs/executor.ts
import type { WorkContext } from '../context';
import { WorkError, type DocumentField, type WorkRunRow, type WorkTaskRow, type WorkRunError } from '../types';
import { taskAccess } from '../access';
import { applySlotLabels } from '../template-labels';
import { estimateRunCostKrw } from '@/lib/usage-reservation';
import { DEFAULT_COST_CAP_KRW } from '../workflows/currentize/limits';
import { definitionFor, getWorkflowImpl, applyPrefill } from '../workflows';
import { checkForm, formFacts } from '../workflows/form';
import { fieldsFromSlots, mergeGenerated, normalizeStoredFields } from '../documents/fields';
import { loadTemplateBytes } from '../documents/templates';
import { readFillableTemplate } from '../documents/generate-file';
import { computeReviewItems } from '../review';
import { loadSourceTexts, loadSourceExtracts } from '../sources';
import { aggregateCollection, parseDecisions, type CollectionResult } from '../workflows/collection/aggregate';
import type { ComposeSource } from '../generation/compose';
import type { NewReviewItem } from '../store/types';
import { gatherEvidence } from '../workflows/regulations/gather';
import { numberEvidence, isUsable, normalizeDate, type RegulationEvidence } from '../workflows/regulations/evidence';
import { settleFindings, memoFieldValues, kstDate, type RegulationDraft, type RegulationOutcome } from '../workflows/regulations/memo';
import type { RegulationPlan } from '../workflows/regulations/model';
import { verifyItems, verifyMeta, type ExtractedItem, type VerifySource } from '../workflows/items/verify';
import { ITEMS_WORKFLOWS, departmentCandidates, flagReviewItems, type ItemsWorkflowKey } from '../workflows/items/specs';
import { reconcile, type SettlementResult } from '../workflows/settlement/reconcile';
import { factLines, qaReviewItems, verifyQa, type QaResult } from '../workflows/qa/verify';
import { auditFieldValues, replyFieldValues } from '../workflows/qa/output';
import { callModel, buildFileStep, type StepFn } from './shared';
import { opGenerateCurrentize, usesCurrentize } from './currentize-op';
import { currentizeReviewItems } from '../workflows/currentize/review';
import type { CurrentizeContent } from '../workflows/currentize/plan';
import { stripInternalIds } from '../generation/strip-ids';

/**
 * 실행 하나를 끝까지 처리한다 — 작업자(runs/worker.ts)가 lease를 잡은 실행만 넘긴다.
 *
 *  - 단계마다 체크포인트(work_run_steps)를 남긴다. 다시 시도하면 끝난 단계(모델 호출 포함)를 건너뛴다 —
 *    같은 응답을 두 번 과금하지 않는다. 실제로 두 번 불렀다면(체크포인트 전에 죽음) 두 번 기록된다(그게 사실이다)
 *  - 단계 사이에 lease를 늘린다(heartbeat). lease를 잃었으면 결과를 쓰지 않고 멈춘다 — 다른 작업자가 이어 받는다
 *  - 문서 판 저장은 기준 판·현재 실행 확인을 DB가 원자적으로 한다(늦게 끝난 옛 실행이 새 판을 덮지 않음)
 *  - 실패는 안전한 문구만 남긴다(원문·키·서명 주소 없음). 일시 장애(모델·저장소)는 다시 시도, 입력 문제는 바로 실패
 */
export const LEASE_SECONDS = 120;
const RETRYABLE: ReadonlySet<string> = new Set(['LLM_UNAVAILABLE', 'STORAGE_FAILED', 'LLM_INVALID_OUTPUT', 'SOURCE_UNAVAILABLE', 'USAGE_RESERVED']);

class LeaseLost extends Error {}

export interface RunOutcome {
  runId: string;
  finish: string;
  error?: WorkRunError;
}

function toRunError(e: unknown): WorkRunError {
  if (e instanceof WorkError) return { code: e.code, safeMessage: e.message, retryable: RETRYABLE.has(e.code) };
  return { code: 'INTERNAL', safeMessage: '처리 중 오류가 났습니다. 다시 시도해 주세요.', retryable: true };
}

/**
 * 실행을 계속해도 되는지(2026-12-06 — A23) — 새 단계를 시작하기 전마다 본다.
 *  - 취소 요청이 왔으면 멈춘다. 예전엔 실행을 시작할 때만 봐서, 화면이 '지금 단계가 끝나면 멈춥니다'라고 알려도 남은 단계(모델 호출 포함)를 끝까지 돌았다
 *  - 실행을 요청한 사람이 사용 중지·탈퇴했거나, 구성원에서 빠졌거나 '보기만'으로 바뀌었으면(주인을 넘긴 앞 주인 포함) 멈춘다 —
 *    권한이 없어진 사람의 요청으로 모델을 부르고 판을 저장하지 않게. 끝난 단계는 체크포인트에 남고, 다시 시도하지 않는다
 */
export async function guardRun(ctx: WorkContext, run: WorkRunRow): Promise<void> {
  const org = run.organization_id;
  const fresh = await ctx.store.getRun(run.id, org);
  if (fresh?.cancel_requested_at) throw new WorkError('CANCELED', '실행을 취소했습니다.', 409);
  const task = await ctx.store.getTask(run.task_id, org);
  if (!task) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);
  if (!(await ctx.store.isUserActive(run.requested_by))) {
    throw new WorkError('FORBIDDEN', '실행을 요청한 사람이 더 이상 서비스를 쓸 수 없어 멈췄습니다.', 403, { retryable: false });
  }
  const members = task.owner_id === run.requested_by ? [] : await ctx.store.getMembers(task.id);
  const access = taskAccess(task, { userId: run.requested_by, organizationId: org, departmentId: task.department_id, isAdmin: false, managedDepartmentIds: [] }, members);
  if (!access.edit) throw new WorkError('FORBIDDEN', '실행을 요청한 사람의 이 작업 권한이 없어져 멈췄습니다.', 403, { retryable: false });
}

export async function processRun(ctx: WorkContext, run: WorkRunRow, workerId: string): Promise<RunOutcome> {
  const org = run.organization_id;
  const step = async <T extends Record<string, unknown>>(name: string, fn: () => Promise<T>): Promise<T> => {
    const done = await ctx.store.getStep(run.id, name);
    if (done?.status === 'succeeded' && done.output) return done.output as T;
    await guardRun(ctx, run);
    await ctx.store.saveStep(run.id, org, name, run.attempt, 'running', null);
    const out = await fn();
    await ctx.store.saveStep(run.id, org, name, run.attempt, 'succeeded', out);
    if (!(await ctx.store.heartbeat(run.id, workerId, LEASE_SECONDS))) throw new LeaseLost();
    return out;
  };

  let reservation: { id: string; departmentId: string } | null = null;
  try {
    await guardRun(ctx, run);
    const task = await ctx.store.getTask(run.task_id, org);
    if (!task) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);

    // (A26) 모델을 부르는 실행은 시작 전에 많으면 쓸 금액을 예약하고, 한도 확인은 자기 예약을 빼고 본다
    let runCtx = ctx;
    if ((run.operation === 'generate' || run.operation === 'revise') && ctx.reserveUsage) {
      const amountKrw = await estimateWorkRunKrw(ctx, run, task);
      const got = await ctx.reserveUsage(task.department_id, task.owner_id, amountKrw);
      if (!got.ok) {
        const waitable = got.reservedKrw > 0 && got.amountKrw <= got.leftKrw + got.reservedKrw;
        throw new WorkError(waitable ? 'USAGE_RESERVED' : 'USAGE_LIMIT', workReservationMessage(got), 429, waitable ? undefined : { retryable: false });
      }
      if (got.id) {
        reservation = { id: got.id, departmentId: task.department_id };
        const excludeReservationId = got.id;
        runCtx = { ...ctx, checkLimit: (d, u) => ctx.checkLimit(d, u, { excludeReservationId }) };
      }
    }

    let result: Record<string, unknown>;
    if (run.operation === 'generate') result = await opGenerate(runCtx, run, task, step);
    else if (run.operation === 'package') result = await opPackage(runCtx, run, task, step);
    else if (run.operation === 'revise') result = await opRevise(runCtx, run, task, step);
    else throw new WorkError('INVALID_INPUT', `지원하지 않는 실행입니다: ${run.operation}`);

    const finish = await ctx.store.finishRun(run.id, workerId, 'succeeded', null, result, 0);
    if (finish === 'succeeded') {
      await ctx.store.insertEvent({ organizationId: org, taskId: task.id, actorId: run.requested_by, type: `run.${run.operation}.succeeded`, details: { run_id: run.id } });
    }
    return { runId: run.id, finish };
  } catch (e) {
    if (e instanceof LeaseLost) return { runId: run.id, finish: 'lost' };
    const err = toRunError(e);
    if (err.code === 'SUPERSEDED' || err.code === 'VERSION_CONFLICT') err.retryable = false;
    // 일시 장애 코드라도 다시 시도해도 같은 경우(고정한 원자료가 지워짐 등)는 던진 쪽이 details.retryable=false로 알린다
    if (e instanceof WorkError && (e.details as { retryable?: unknown } | undefined)?.retryable === false) err.retryable = false;
    if (!(e instanceof WorkError)) {
      await ctx.log({ level: 'error', category: 'work', message: '업무 실행 중 예외', details: { run_id: run.id, operation: run.operation, error: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300) } });
    }
    const delay = Math.min(300, 5 * 2 ** Math.max(0, run.attempt - 1));
    const finish = await ctx.store.finishRun(run.id, workerId, 'failed', err, null, delay);
    if (finish !== 'requeued' && finish !== 'lost') {
      // 끝난 실패 — 작업을 처리 중에서 되돌린다(입력·편집본은 그대로 남는다)
      const task = await ctx.store.getTask(run.task_id, org);
      if (task && task.current_run_id === run.id && task.status === 'processing') {
        await ctx.store.setTaskStatus(task.id, org, task.current_document_version_id ? 'needs_review' : 'ready');
      }
      if (run.operation === 'revise' && typeof run.payload.proposalId === 'string') {
        await ctx.store.updateProposal(run.payload.proposalId, org, { status: 'failed' }, 'pending');
      }
      await ctx.store.insertEvent({ organizationId: org, taskId: run.task_id, actorId: run.requested_by, type: `run.${run.operation}.failed`, details: { run_id: run.id, code: err.code } });
    }
    return { runId: run.id, finish, error: err };
  } finally {
    // 끝났든 실패했든 예약을 푼다(못 풀어도 기한 10분이 지나면 세지 않는다)
    if (reservation && ctx.releaseUsage) await ctx.releaseUsage(reservation.id, reservation.departmentId);
  }
}

/**
 * 업무 실행이 많으면 쓸 금액(원) — 넉넉히. 초안 만들기는 원자료 글이 입력에 실리는 모델 호출 몇 번(WORK_RESERVE_GENERATE),
 * AI 수정은 한 번(WORK_RESERVE_REVISE), 현행화를 쓰는 업무는 현행화 원가 상한과 견줘 큰 쪽. 실제 사용은 사용 기록으로 센다
 */
export const WORK_RESERVE_GENERATE = { calls: 3, baseChars: 40_000 };
export const WORK_RESERVE_REVISE = { calls: 1, baseChars: 30_000 };

export async function estimateWorkRunKrw(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow): Promise<number> {
  const modelId = await ctx.resolveModel(task.department_id, null);
  const shape = run.operation === 'revise' ? WORK_RESERVE_REVISE : WORK_RESERVE_GENERATE;
  const base = estimateRunCostKrw({ modelId, ...shape });
  const currentize = run.operation === 'generate' && getWorkflowImpl(task.workflow_key)?.usesCurrentizeWhenPrior ? ctx.costCapKrw ?? DEFAULT_COST_CAP_KRW : 0;
  return Math.max(base, currentize);
}

const RESERVE_SCOPE_LABEL = { department: '부서의 이번 달 남은 한도', user: '이번 달 개인 남은 한도', organization: '연간 계약의 남은 금액' } as const;

export function workReservationMessage(r: { scope: 'department' | 'user' | 'organization'; amountKrw: number; leftKrw: number; reservedKrw: number }): string {
  const won = (n: number) => `${Math.round(n).toLocaleString()}원`;
  const others = r.reservedKrw > 0 ? `(실행 중인 다른 작업·앱이 예약한 ${won(r.reservedKrw)}을 빼고)` : '';
  return `이 업무 실행은 많으면 약 ${won(r.amountKrw)}이 들 수 있는데 ${RESERVE_SCOPE_LABEL[r.scope]}가 ${won(r.leftKrw)}${others}이라 도중에 멈추지 않도록 시작하지 않았습니다. `
    + (r.reservedKrw > 0 ? '실행 중인 다른 작업이 끝난 뒤 다시 시도하거나 ' : '')
    + '관리자에게 한도 조정을 요청하세요.';
}

interface Prepared extends Record<string, unknown> {
  fields: DocumentField[];
  targetIds: string[];
  facts: { label: string; value: string }[];
  sources: ComposeSource[];
  templateVersionId: string;
  sourceIds: string[];
  departmentId: string;
}

async function prepareFields(ctx: WorkContext, task: WorkTaskRow): Promise<Prepared> {
  const impl = getWorkflowImpl(task.workflow_key);
  if (!impl) throw new WorkError('WORKFLOW_NOT_READY', '이 업무는 아직 준비 중입니다.', 409);
  const def = definitionFor(task.workflow_key);
  const form = checkForm(def, task.form);
  if (form.missing.length) {
    throw new WorkError('REQUIRED_INPUT_MISSING', `필수 입력이 비어 있습니다: ${form.missing.map((m) => m.label).join(', ')}`, 422, { missing: form.missing.map((m) => m.key) });
  }
  const limit = await ctx.checkLimit(task.department_id, task.owner_id);
  if (!limit.allowed) throw new WorkError('USAGE_LIMIT', limit.message ?? '기관 사용 한도에 걸려 실행할 수 없습니다.', 429);
  if (!task.template_version_id) throw new WorkError('TEMPLATE_MISSING', '양식을 고르지 않았습니다.', 422);
  const tv = await ctx.store.getTemplateVersion(task.template_version_id, task.organization_id);
  if (!tv) throw new WorkError('TEMPLATE_MISSING', '고른 양식을 찾을 수 없습니다.', 404);
  const bytes = await loadTemplateBytes(ctx.files, tv);
  const read = await readFillableTemplate(bytes, tv.file_name);

  // 기관 전체 관리자가 정한 칸 이름(2026-12-06, manifest.labels) — 업무가 꼭 쓰는 칸 이름과 맞추게
  let fields = fieldsFromSlots(applySlotLabels(read.slots, tv.manifest), impl.requiredFieldLabels);
  if (task.current_document_version_id) {
    const cur = await ctx.store.getVersion(task.current_document_version_id, task.organization_id);
    // 같은 양식 판이면 지금 판의 칸(직원 수정·잠금)을 이어 받는다
    if (cur && cur.template_version_id === tv.id) fields = normalizeStoredFields(cur.fields);
  }
  const organizationName = await ctx.store.getOrganizationName(task.organization_id);
  const departmentName = await ctx.store.getDepartmentName(task.department_id, task.organization_id);
  fields = applyPrefill(fields, impl.prefill(form.values, { organizationName, departmentName, today: kstDate(ctx.now()) }));
  const sources = await loadSourceTexts(ctx, task);
  const documentPolicy = getDocumentAppPolicy(task.workflow_key);
  if (documentPolicy && (sources.length > documentPolicy.maxSources || sources.reduce((sum, source) => sum + source.text.length, 0) > documentPolicy.maxChars)) {
    throw new WorkError('SOURCE_TOO_LARGE', `${documentPolicy.label}은 ${Number.isFinite(documentPolicy.maxSources) ? `문서 ${documentPolicy.maxSources}개 이하·` : ''}읽힌 원문 ${documentPolicy.maxChars.toLocaleString('ko-KR')}자까지 지원합니다. 자료를 나눠 주세요.`, 422);
  }
  // AI가 채울 칸: 잠기지 않았고, 직원이 고치거나 폼에서 채우지 않았으며, 직원이 정할 칸이 아닌 것
  const targetIds = fields
    .filter((f) => isDocumentAppTarget(task.workflow_key, f.label) && !f.locked && f.origin !== 'user' && f.origin !== 'form' && !impl.humanOnlyLabels.includes(f.label))
    .map((f) => f.id);
  return {
    fields,
    targetIds,
    facts: formFacts(def, form.values),
    sources,
    templateVersionId: tv.id,
    sourceIds: sources.map((s) => s.id),
    departmentId: task.department_id,
  };
}

async function composeStep(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, p: Prepared, instruction?: string, onlyIds?: string[]) {
  const def = definitionFor(task.workflow_key);
  const targetIds = onlyIds ?? p.targetIds;
  if (targetIds.length === 0) return { values: {}, missing: [], mode: ctx.generatorMode, model: null };
  const options = await workModelOptions(ctx, task);
  const model = options.model;
  const organizationName = await ctx.store.getOrganizationName(task.organization_id);
  const res = await callModel(ctx, run, task, 'compose', () => ctx.generator.compose(
    {
      workflowName: def.name,
      workflowPurpose: def.purpose,
      title: task.title,
      facts: p.facts,
      fields: p.fields,
      targetIds,
      sources: p.sources,
      organizationName,
      instruction,
      rules: def.validationRules,
    },
    { ...options, model }
  ), run.operation === 'revise' ? 'work_revise' : 'work_generate');
  if (getDocumentAppPolicy(task.workflow_key)) {
    const allowed = new Set(p.sources.map((s) => s.id));
    if (Object.values(res.values).some((v) => v.value.trim() && !v.evidenceIds.some((id) => allowed.has(id)))) {
      throw new WorkError('LLM_INVALID_OUTPUT', '생성 결과의 근거 문서 연결이 빠졌습니다. 다시 생성해 주세요.', 502);
    }
    const main = p.fields.find((f) => f.label === getDocumentAppPolicy(task.workflow_key)!.mainLabel);
    const output = main ? res.values[main.id] : null;
    if (task.workflow_key === 'document-faq' && output?.value.trim()) {
      try {
        const items = verifyFaq(output.value, p.sources, Number(task.form.questionCount));
        output.value = formatFaq(items, p.sources);
        output.evidenceIds = [...new Set(items.flatMap((item) => item.sourceId ? [item.sourceId] : []))];
      } catch {
        throw new WorkError('LLM_INVALID_OUTPUT', 'FAQ 형식이나 답변별 원문 인용이 맞지 않아 저장하지 않았습니다. 다시 생성해 주세요.', 502);
      }
    }
    if (task.workflow_key === 'document-rewrite' && output?.value.trim() && !rewriteNumbersPreserved(p.sources.map((s) => s.text).join('\n'), output.value)) {
      throw new WorkError('LLM_INVALID_OUTPUT', '원문의 숫자·날짜 표기가 달라져 결과를 저장하지 않았습니다. 다시 생성해 주세요.', 502);
    }
    if (task.workflow_key === 'document-translation' && output?.value.trim() && !translationNumbersPreserved(p.sources.map((s) => s.text).join('\n'), output.value)) {
      throw new WorkError('LLM_INVALID_OUTPUT', '번역문의 숫자·날짜 값이 달라져 결과를 저장하지 않았습니다. 다시 생성해 주세요.', 502);
    }
    if (output?.value.trim()) {
      const used = new Set(Object.values(res.values).flatMap((v) => v.evidenceIds));
      const names = p.sources.filter((s) => used.has(s.id)).map((s) => s.name.replace(/[\r\n]/g, ' '));
      if (names.length) output.value += `\n\n[참고 자료]\n${names.map((name) => `- ${name}`).join('\n')}`;
    }
  }
  // 칸 글에 새어 든 내부 원자료 id(UUID)를 걷어낸다 — FAQ처럼 칸 글이 형식상 id를 품는 업무는 위에서 이미 이름으로 바꿨다
  for (const v of Object.values(res.values)) v.value = stripInternalIds(v.value);
  return { values: res.values, missing: res.missing, mode: res.mode, model: res.usage?.model ?? null };
}

/**
 * 취합 — 모델을 부르지 않는다. 원자료 표 → 표 엔진 → 부서·항목별 합(숫자는 프로그램이 냄) → 판(content.result) → 엑셀.
 * 직원 결정(중복 포함·제외·단위·잠정 승인)은 실행 내용(payload.decisions) → 없으면 지금 판의 결정 → 없으면 기본값.
 */
async function opGenerateCollection(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  const def = definitionFor(task.workflow_key);
  const form = checkForm(def, task.form);
  if (form.missing.length) {
    throw new WorkError('REQUIRED_INPUT_MISSING', `필수 입력이 비어 있습니다: ${form.missing.map((m) => m.label).join(', ')}`, 422);
  }
  const computed = await step('aggregate', async () => {
    // 기준 양식(template)으로 올린 파일은 부서 제출이 아니다 — 합에 넣지 않는다
    const sources = (await loadSourceExtracts(ctx, task)).filter((x) => x.purpose !== 'template');
    if (!sources.length) throw new WorkError('REQUIRED_INPUT_MISSING', '읽힌 원자료가 없습니다.', 422);
    const expected = (form.values.expectedDepartments as string[]) ?? [];
    const fieldNames = ((form.values.fieldDefinitions as { name: string }[]) ?? []).map((f) => f.name);
    let previous: unknown = undefined;
    if (task.current_document_version_id) {
      const cur = await ctx.store.getVersion(task.current_document_version_id, task.organization_id);
      previous = (cur?.content as { result?: CollectionResult } | null)?.result?.decisions;
    }
    const decisions = parseDecisions(run.payload.decisions ?? previous, sources.map((x) => x.id), expected, fieldNames);
    const result = aggregateCollection({ sources, expectedDepartments: expected, fieldNames, decisions });
    return { result, sourceIds: sources.map((x) => x.id) } as unknown as Record<string, unknown>;
  });
  const result = computed.result as CollectionResult;
  const saved = await step('save_version', async () => {
    const existing = await ctx.store.getVersionByRun(task.id, run.id);
    if (existing) return { versionId: existing.id, version: existing.version };
    const v = await ctx.store.saveVersion({
      taskId: task.id,
      organizationId: task.organization_id,
      baseVersion: run.base_version,
      fields: [],
      content: { result },
      templateVersionId: null,
      origin: 'generate',
      reason: run.payload.decisions ? '직원 결정을 반영해 다시 취합' : '원자료 취합',
      actorId: run.requested_by,
      runId: run.id,
      sourceIds: computed.sourceIds as string[],
    });
    return { versionId: v.id, version: v.version };
  });
  await step('review', async () => {
    await ctx.store.replaceReviewItems(task.id, task.organization_id, saved.versionId, result.review.map((r) => ({ ...r, field_ids: [] })));
    return { count: result.review.length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, saved.versionId));
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  return { versionId: saved.versionId, version: saved.version, artifactId: file.artifactId, provisional: result.provisional };
}

/** 규정 판(content.regulations)에 저장하는 것 — 그때 찾은 근거·판정·유보를 그대로 남긴다(감사: '무엇을 보고 썼나') */
export interface RegulationContent {
  schema: 'regulations/1';
  basisDate: string;
  plan: RegulationPlan;
  evidence: RegulationEvidence[];
  outcome: RegulationOutcome;
  unavailable: string[];
  review: NewReviewItem[];
  mode: 'llm' | 'mock';
}

/** 규정 판의 확인 사항 — 유보·제외 근거·시행일 미확인·쓸 수 없던 자료 범위 */
export function regulationReviewItems(c: Pick<RegulationContent, 'evidence' | 'outcome' | 'unavailable'>, fieldIdOf: (label: string) => string | null): NewReviewItem[] {
  const items: NewReviewItem[] = [];
  const opinion = fieldIdOf('검토 의견');
  const reservedField = fieldIdOf('유보·확인 필요');
  if (!c.outcome.findings.length) {
    items.push({ severity: 'warning', code: 'NO_SUPPORTED_FINDING', message: '확인한 근거로 받친 의견이 없어 판단을 유보했습니다. 근거를 더 올리거나 담당 부서에 확인하세요.', field_ids: opinion ? [opinion] : [] });
  }
  for (const r of c.outcome.reservations.slice(0, 10)) {
    items.push({ severity: 'warning', code: 'RESERVED', message: `유보: ${r.text.slice(0, 160)} — ${r.reason}`, field_ids: reservedField ? [reservedField] : [] });
  }
  if (c.outcome.findings.some((f) => f.dateCheck)) {
    items.push({ severity: 'warning', code: 'EFFECTIVE_DATE_UNKNOWN', message: '시행일을 확인하지 못한 근거로만 받친 의견이 있습니다. 적용 기준일에 그 판이 시행 중이었는지 확인하세요.', field_ids: opinion ? [opinion] : [] });
  }
  const excluded = c.evidence.filter((e) => !isUsable(e.applicability));
  if (excluded.length) {
    items.push({ severity: 'info', code: 'EVIDENCE_EXCLUDED', message: `근거 ${excluded.length}건을 뺐습니다(기준일 뒤 시행·다른 기관 자료): ${excluded.slice(0, 4).map((e) => e.id).join(', ')}`, field_ids: [] });
  }
  for (const u of c.unavailable) items.push({ severity: 'warning', code: 'SOURCE_LIMITED', message: `찾지 못한 자료 범위 — ${u}`, field_ids: [] });
  return items;
}

/**
 * 규정·지침 확인 — 찾을 말(모델) → 근거 모으기(기관 문서·공통 기준·법령·추가 자료, 프로그램) → 적용 판정(프로그램)
 * → 근거 번호를 단 의견 초안(모델) → 근거 없는 문장은 유보로(프로그램) → 메모 칸(위치·시행일은 프로그램) → 판·확인 사항·HWPX
 */
async function opGenerateRegulations(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  if (!ctx.regulations) throw new WorkError('WORKFLOW_NOT_READY', '이 업무는 아직 준비 중입니다.', 409);
  const { providers, model: regModel } = ctx.regulations;
  const p = await step('prepare', () => prepareFields(ctx, task));
  const labels = new Set(p.fields.map((f) => f.label));
  if (!labels.has('검토 의견') || !labels.has('근거')) {
    throw new WorkError('TEMPLATE_UNSUPPORTED', "근거 검토 메모 양식에는 '검토 의견'·'근거' 칸이 있어야 합니다. 표준 근거 검토 메모 양식을 고르세요.", 422);
  }
  const def = definitionFor(task.workflow_key);
  const fact = (key: string) => p.facts.find((f) => f.label === def.inputs.find((i) => i.key === key)?.label)?.value ?? '';
  const question = fact('question');
  const basisDate = fact('basisDate');
  const scopeText = fact('scope');
  const organizationName = await ctx.store.getOrganizationName(task.organization_id);
  const planned = await step('plan', async () => {
    const options = await workModelOptions(ctx, task);
    const model = options.model;
    const r = await callModel(ctx, run, task, 'plan', () => regModel.plan({ question, scope: scopeText, basisDate, organizationName }, { ...options, model }));
    return { plan: r.plan, mode: r.mode } as unknown as Record<string, unknown>;
  });
  const plan = planned.plan as RegulationPlan;
  const gathered = await step('gather', async () => {
    const basis = normalizeDate(basisDate);
    const g = await gatherEvidence(providers, { organizationId: task.organization_id, organizationName, departmentId: task.department_id, ...(task.app_snapshot?.documentScope === 'selected-agent' ? { agentId: task.app_snapshot.agentId } : {}), ...(basis ? { basisDate: basis } : {}) }, plan, p.sources);
    return { evidence: numberEvidence(g.raw, { basisDate, organizationName }), unavailable: g.unavailable } as unknown as Record<string, unknown>;
  });
  const evidence = gathered.evidence as RegulationEvidence[];
  const unavailable = gathered.unavailable as string[];
  const drafted = await step('compose', async () => {
    const options = await workModelOptions(ctx, task);
    const model = options.model;
    const r = await callModel(ctx, run, task, 'review', () => regModel.review({ question, scope: scopeText, basisDate, organizationName, evidence }, { ...options, model }));
    return { draft: r.draft, mode: r.mode } as unknown as Record<string, unknown>;
  });
  const outcome = settleFindings(drafted.draft as RegulationDraft, evidence);
  const mode = drafted.mode as 'llm' | 'mock';
  const saved = await step('save_version', async () => {
    const existing = await ctx.store.getVersionByRun(task.id, run.id);
    if (existing) return { versionId: existing.id, version: existing.version };
    const memo = memoFieldValues({
      title: task.title,
      question,
      basisDate,
      scope: scopeText,
      departmentName: await ctx.store.getDepartmentName(task.department_id, task.organization_id),
      today: kstDate(ctx.now()),
      evidence,
      outcome,
      unavailable,
    });
    const idOf = (label: string) => p.fields.find((f) => f.label === label)?.id ?? null;
    const systemValues: Record<string, { value: string }> = {};
    for (const [label, value] of Object.entries(memo.system)) {
      const id = idOf(label);
      if (id) systemValues[id] = { value };
    }
    let fields = mergeGenerated(p.fields, systemValues, { origin: 'system' }).fields;
    const opinionId = idOf('검토 의견')!;
    fields = mergeGenerated(fields, { [opinionId]: { value: memo.opinion, evidenceIds: [...new Set(outcome.findings.flatMap((f) => f.evidenceIds))] } }, { origin: 'ai' }).fields;
    const review = regulationReviewItems({ evidence, outcome, unavailable }, idOf);
    const content: RegulationContent = { schema: 'regulations/1', basisDate, plan, evidence, outcome, unavailable, review, mode };
    const v = await ctx.store.saveVersion({
      taskId: task.id,
      organizationId: task.organization_id,
      baseVersion: run.base_version,
      fields,
      content: { regulations: content },
      templateVersionId: p.templateVersionId,
      origin: 'generate',
      reason: mode === 'mock' ? '시험 모드로 근거 검토 메모 생성' : '근거 검토 메모 생성',
      actorId: run.requested_by,
      runId: run.id,
      sourceIds: p.sourceIds,
    });
    return { versionId: v.id, version: v.version };
  });
  const review = await step('review', async () => {
    const v = (await ctx.store.getVersion(saved.versionId, task.organization_id))!;
    const content = (v.content as { regulations?: RegulationContent } | null)?.regulations;
    const general = computeReviewItems({
      fields: normalizeStoredFields(v.fields),
      missing: [],
      knownText: [...p.facts.map((f) => f.value), ...evidence.map((e) => e.text)].join('\n'),
      testMode: mode === 'mock',
    });
    const items = [...general, ...(content?.review ?? [])];
    await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, items);
    return { blocking: items.filter((i) => i.severity === 'blocking').length, warning: items.filter((i) => i.severity === 'warning').length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, saved.versionId));
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  return { versionId: saved.versionId, version: saved.version, artifactId: file.artifactId, review, mode, evidence: evidence.length, findings: outcome.findings.length };
}

/** 항목 판(content.items) — 그때 뽑은 항목·원문 인용·확인 표시를 그대로 남긴다 */
export interface ItemsContent {
  schema: 'items/1';
  name: string;
  typeLabel: string;
  columns: { key: string; label: string; type: string }[];
  items: ExtractedItem[];
  meta: Record<string, string>;
  summary: string;
  /** 처리표의 추가 열(담당 부서 후보 등) */
  extra: { label: string; values: Record<string, string> }[] | null;
  review: NewReviewItem[];
  mode: 'llm' | 'mock';
}

/**
 * 접수공문·회의·인수인계 — 원자료 → 항목 뽑기(모델, 원문 인용) → 원문 대조·날짜/사람 거르기(프로그램)
 * → (양식이 있으면) 칸 채우기(프로그램) → 업무별 확인 사항 → 처리표 XLSX·HWPX
 */
async function opGenerateItems(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  if (!ctx.items) throw new WorkError('WORKFLOW_NOT_READY', '이 업무는 아직 준비 중입니다.', 409);
  const wf = ITEMS_WORKFLOWS[task.workflow_key as ItemsWorkflowKey];
  if (!wf) throw new WorkError('WORKFLOW_NOT_READY', '이 업무는 아직 준비 중입니다.', 409);
  const impl = getWorkflowImpl(task.workflow_key)!;
  const def = definitionFor(task.workflow_key);
  const form = checkForm(def, task.form);
  if (form.missing.length) {
    throw new WorkError('REQUIRED_INPUT_MISSING', `필수 입력이 비어 있습니다: ${form.missing.map((m) => m.label).join(', ')}`, 422);
  }
  const limit = await ctx.checkLimit(task.department_id, task.owner_id);
  if (!limit.allowed) throw new WorkError('USAGE_LIMIT', limit.message ?? '기관 사용 한도에 걸려 실행할 수 없습니다.', 429);
  const p = impl.defaultTemplateRef ? await step('prepare', () => prepareFields(ctx, task)) : null;

  const extracts = (await loadSourceExtracts(ctx, task)).filter((s) => s.purpose !== 'template');
  // 접수: '공문·붙임'(request)에서 뽑고 업무분장표(reference)는 부서 후보에만 쓴다. request가 없으면 올린 것 전부에서 뽑는다
  const requestSources = task.workflow_key === 'intake' && extracts.some((s) => s.purpose === 'request') ? extracts.filter((s) => s.purpose === 'request') : extracts;
  const mapSources = task.workflow_key === 'intake' && requestSources !== extracts ? extracts.filter((s) => s.purpose !== 'request') : [];
  const sources: VerifySource[] = requestSources.map((s) => ({ id: s.id, name: s.name, text: s.text }));
  // 인수인계: 직원이 직접 적은 '담당자 확인 현황'도 원자료다(다른 자료보다 우선 — 규칙에 적음)
  if (task.workflow_key === 'handover' && typeof form.values.confirmedStatus === 'string' && form.values.confirmedStatus.trim()) {
    sources.unshift({ id: 'confirmed', name: '담당자 확인 현황(직원 입력)', text: form.values.confirmedStatus });
  }
  if (!sources.length) throw new WorkError('REQUIRED_INPUT_MISSING', '읽힌 원자료가 없습니다. 원자료를 올려 주세요.', 422);

  const extracted = await step('compose', async () => {
    const options = await workModelOptions(ctx, task);
    const model = options.model;
    const r = await callModel(ctx, run, task, 'extract', () => ctx.items!.model.extract({ workflowName: def.name, title: task.title, facts: formFacts(def, form.values), sources, spec: wf.spec }, { ...options, model }));
    return { items: r.items, meta: r.meta, summary: r.summary, mode: r.mode } as unknown as Record<string, unknown>;
  });
  const mode = extracted.mode as 'llm' | 'mock';
  const items = verifyItems(extracted.items as never, sources, wf.spec);
  const meta = verifyMeta((extracted.meta ?? {}) as Record<string, unknown>, sources, wf.spec);
  const candidates = mapSources.length ? departmentCandidates(items, mapSources.map((s) => s.text).join('\n')) : undefined;
  const summary = typeof extracted.summary === 'string' ? extracted.summary : '';
  const c = { form: form.values, items, meta: meta.values, summary, departmentCandidates: candidates };

  const saved = await step('save_version', async () => {
    const existing = await ctx.store.getVersionByRun(task.id, run.id);
    if (existing) return { versionId: existing.id, version: existing.version };
    let fields: DocumentField[] = p ? p.fields : [];
    if (p && wf.fieldValues) {
      const values = wf.fieldValues(c);
      const byLabel: Record<string, { value: string }> = {};
      for (const f of fields) if (values[f.label] !== undefined) byLabel[f.id] = { value: values[f.label] };
      fields = mergeGenerated(fields, byLabel, { origin: 'system' }).fields;
      // 요약(업무 개요 등)은 모델 글이다 — 출처를 'AI 초안'으로 바로잡는다
      if (summary) fields = fields.map((f) => (f.label === '업무 개요' && f.value === values['업무 개요'] ? { ...f, origin: 'ai' as const } : f));
    }
    const review = [...flagReviewItems(items), ...wf.checks(c), ...meta.notes.map((n) => ({ severity: 'info' as const, code: 'META_UNVERIFIED', message: n, field_ids: [] }))];
    const content: ItemsContent = {
      schema: 'items/1',
      name: wf.spec.name,
      typeLabel: wf.spec.typeColumn.label,
      columns: wf.spec.columns.map((x) => ({ key: x.key, label: x.label, type: x.type })),
      items,
      meta: meta.values,
      summary,
      extra: candidates ? [{ label: '담당 부서 후보(업무분장표)', values: Object.fromEntries(Object.entries(candidates).map(([k, v]) => [k, v.join(', ')])) }] : null,
      review,
      mode,
    };
    const v = await ctx.store.saveVersion({
      taskId: task.id,
      organizationId: task.organization_id,
      baseVersion: run.base_version,
      fields,
      content: { items: content },
      templateVersionId: p?.templateVersionId ?? null,
      origin: 'generate',
      reason: mode === 'mock' ? `시험 모드로 ${wf.spec.name} 정리` : `${wf.spec.name} 정리`,
      actorId: run.requested_by,
      runId: run.id,
      sourceIds: requestSources.map((s) => s.id),
    });
    return { versionId: v.id, version: v.version };
  });
  const review = await step('review', async () => {
    const v = (await ctx.store.getVersion(saved.versionId, task.organization_id))!;
    const content = (v.content as { items?: ItemsContent } | null)?.items;
    const vf = normalizeStoredFields(v.fields);
    const general = vf.length
      ? computeReviewItems({
          fields: vf,
          missing: vf.filter((f) => impl.humanOnlyLabels.includes(f.label) && !f.value.trim()).map((f) => ({ fieldId: f.id, reason: '직원이 정하는 칸입니다(AI가 채우지 않음).' })),
          knownText: [...formFacts(def, form.values).map((f) => f.value), ...sources.map((s) => s.text)].join('\n'),
          testMode: mode === 'mock',
        })
      : computeReviewItems({ fields: [], missing: [], knownText: '', testMode: mode === 'mock' });
    const all = [...general, ...(content?.review ?? [])];
    await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, all);
    return { blocking: all.filter((i) => i.severity === 'blocking').length, warning: all.filter((i) => i.severity === 'warning').length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, saved.versionId));
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  return { versionId: saved.versionId, version: saved.version, artifactId: file.artifactId, review, mode, items: items.length };
}

/**
 * 예산·정산 대사 — 모델을 부르지 않는다. 원자료 표·글 → 대사(프로그램) → 판(content.settlement) → 대사표 엑셀
 */
async function opGenerateSettlement(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  const def = definitionFor(task.workflow_key);
  const form = checkForm(def, task.form);
  if (form.missing.length) {
    throw new WorkError('REQUIRED_INPUT_MISSING', `필수 입력이 비어 있습니다: ${form.missing.map((m) => m.label).join(', ')}`, 422);
  }
  const computed = await step('aggregate', async () => {
    const sources = await loadSourceExtracts(ctx, task);
    if (!sources.length) throw new WorkError('REQUIRED_INPUT_MISSING', '읽힌 원자료가 없습니다.', 422);
    const result = reconcile({ sources: sources.map((s) => ({ id: s.id, name: s.name, purpose: s.purpose, text: s.text, tables: s.tables, warnings: s.warnings })), period: String(form.values.period ?? '') });
    return { result, sourceIds: sources.map((s) => s.id) } as unknown as Record<string, unknown>;
  });
  const result = computed.result as SettlementResult;
  const saved = await step('save_version', async () => {
    const existing = await ctx.store.getVersionByRun(task.id, run.id);
    if (existing) return { versionId: existing.id, version: existing.version };
    const v = await ctx.store.saveVersion({
      taskId: task.id,
      organizationId: task.organization_id,
      baseVersion: run.base_version,
      fields: [],
      content: { settlement: result },
      templateVersionId: null,
      origin: 'generate',
      reason: '예산·집행·증빙 대사',
      actorId: run.requested_by,
      runId: run.id,
      sourceIds: computed.sourceIds as string[],
    });
    return { versionId: v.id, version: v.version };
  });
  await step('review', async () => {
    await ctx.store.replaceReviewItems(task.id, task.organization_id, saved.versionId, result.review.map((r) => ({ ...r, field_ids: [] })));
    return { count: result.review.length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, saved.versionId));
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  return { versionId: saved.versionId, version: saved.version, artifactId: file.artifactId, transactions: result.transactions.length };
}

/** 질문별 답변 판(content.qa) */
export interface QaContent {
  schema: 'qa/1';
  result: QaResult;
  review: NewReviewItem[];
  mode: 'llm' | 'mock';
}

/**
 * 민원·문의 회신 / 감사·평가 요구자료 — 질문 나누기·답(모델, 근거 번호) → 검사(프로그램: 누락·근거 없음·약속·다른 사람 정보·
 * 연도 혼합·과거 수치 차이) → 양식 칸 → 판 → HWPX(+ 감사 증빙목록 XLSX)
 */
async function opGenerateQa(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  if (!ctx.qa) throw new WorkError('WORKFLOW_NOT_READY', '이 업무는 아직 준비 중입니다.', 409);
  const impl = getWorkflowImpl(task.workflow_key)!;
  const def = definitionFor(task.workflow_key);
  const kind = task.workflow_key === 'reply' ? 'reply' : 'audit';
  const p = await step('prepare', () => prepareFields(ctx, task));
  const form = checkForm(def, task.form);
  const extracts = (await loadSourceExtracts(ctx, task)).map((s) => ({ id: s.id, name: s.name, text: s.text, purpose: s.purpose }));
  const inquiryText = typeof form.values.inquiry === 'string' ? form.values.inquiry : '';
  const questionSources = kind === 'reply' ? [{ id: 'inquiry', name: '문의 내용', text: inquiryText }] : extracts.filter((s) => s.purpose === 'request');
  const evidenceSources = kind === 'reply' ? extracts.filter((s) => s.purpose !== 'template') : extracts.filter((s) => s.purpose === 'evidence');
  const retrieved = await step('app_evidence', () => retrieveAppEvidence(ctx, task, `${task.title}\n${inquiryText}`));
  evidenceSources.push(...retrieved.sources.map((s) => ({ ...s, purpose: 'evidence' as const })));
  const priorSources = kind === 'audit' ? extracts.filter((s) => s.purpose === 'reference') : [];
  const facts = factLines(typeof form.values.confirmedFacts === 'string' ? form.values.confirmedFacts : '');
  const definitions = Array.isArray(form.values.indicatorDefinitions) ? (form.values.indicatorDefinitions as { name: string }[]).map((d) => d.name).filter(Boolean) : [];
  if (!questionSources.length || !questionSources.some((s) => s.text.trim())) throw new WorkError('REQUIRED_INPUT_MISSING', kind === 'reply' ? '문의 내용이 비어 있습니다.' : '요구서를 올려 주세요.', 422);

  const answered = await step('compose', async () => {
    const options = await workModelOptions(ctx, task);
    const model = options.model;
    const r = await callModel(ctx, run, task, 'answer', () => ctx.qa!.model.answer({ kind, title: task.title, questionSources, evidenceSources, priorSources, facts, definitions }, { ...options, model }));
    return { raw: r.raw, mode: r.mode } as unknown as Record<string, unknown>;
  });
  const mode = answered.mode as 'llm' | 'mock';
  const result = verifyQa(answered.raw as never, { kind, questionSources, evidenceSources, priorSources, facts, inquiryText, definitionsText: definitions.join('\n') });
  const saved = await step('save_version', async () => {
    const existing = await ctx.store.getVersionByRun(task.id, run.id);
    if (existing) return { versionId: existing.id, version: existing.version };
    const values =
      kind === 'reply'
        ? replyFieldValues(result, { title: task.title, recipient: String(form.values.recipient ?? ''), today: kstDate(ctx.now()), departmentName: await ctx.store.getDepartmentName(task.department_id, task.organization_id) })
        : auditFieldValues(result, { title: task.title, organizationName: await ctx.store.getOrganizationName(task.organization_id), definitions });
    const aiLabels = new Set(['답변', '요구 항목별 답변']);
    const byId = (labels: (l: string) => boolean) => Object.fromEntries(p.fields.filter((f) => values[f.label] !== undefined && labels(f.label)).map((f) => [f.id, { value: values[f.label] }]));
    let fields = mergeGenerated(p.fields, byId((l) => !aiLabels.has(l)), { origin: 'system' }).fields;
    fields = mergeGenerated(fields, byId((l) => aiLabels.has(l)), { origin: 'ai' }).fields;
    const content: QaContent = { schema: 'qa/1', result, review: qaReviewItems(result), mode };
    const v = await ctx.store.saveVersion({
      taskId: task.id,
      organizationId: task.organization_id,
      baseVersion: run.base_version,
      fields,
      content: { qa: content, appEvidence: retrieved.sources },
      templateVersionId: p.templateVersionId,
      origin: 'generate',
      reason: mode === 'mock' ? '시험 모드로 질문별 답변' : '질문별 답변',
      actorId: run.requested_by,
      runId: run.id,
      sourceIds: extracts.map((s) => s.id),
    });
    return { versionId: v.id, version: v.version };
  });
  const review = await step('review', async () => {
    const v = (await ctx.store.getVersion(saved.versionId, task.organization_id))!;
    const content = (v.content as { qa?: QaContent } | null)?.qa;
    const vf = normalizeStoredFields(v.fields);
    const general = computeReviewItems({
      fields: vf,
      missing: vf.filter((f) => impl.humanOnlyLabels.includes(f.label) && !f.value.trim()).map((f) => ({ fieldId: f.id, reason: '직원이 정하는 칸입니다(AI가 채우지 않음).' })),
      knownText: [inquiryText, ...facts.map((f) => f.text), ...evidenceSources.map((s) => s.text), ...questionSources.map((s) => s.text), ...definitions].join('\n'),
      testMode: mode === 'mock',
    });
    const all = [...general, ...(content?.review ?? [])];
    await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, all);
    return { blocking: all.filter((i) => i.severity === 'blocking').length, warning: all.filter((i) => i.severity === 'warning').length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, saved.versionId));
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  return { versionId: saved.versionId, version: saved.version, artifactId: file.artifactId, review, mode, questions: result.pairs.length };
}

async function opGenerate(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  const kind = getWorkflowImpl(task.workflow_key)?.kind;
  if (kind === 'settlement') return opGenerateSettlement(ctx, run, task, step);
  if (kind === 'qa') return opGenerateQa(ctx, run, task, step);
  if (kind === 'items') return opGenerateItems(ctx, run, task, step);
  if (kind === 'collection') return opGenerateCollection(ctx, run, task, step);
  if (kind === 'regulations') return opGenerateRegulations(ctx, run, task, step);
  // 보고서 등: 작년 파일이 읽혀 있으면 양식 채우기 대신 현행화(작년 HWPX를 올해로)
  // (다시 시도는 첫 시도의 길 — usesCurrentize)
  if (getWorkflowImpl(task.workflow_key)?.usesCurrentizeWhenPrior && (await usesCurrentize(ctx, run, task))) {
    if (task.app_snapshot?.documentScope === 'selected-agent') throw new WorkError('INVALID_INPUT', '문서함 연결은 새 보고서 작성에서 지원합니다. 현행화는 기본 검색 범위로 새 작업을 만들어 주세요.', 422);
    return opGenerateCurrentize(ctx, run, task, step);
  }
  const p = await step('prepare', () => prepareFields(ctx, task));
  const retrieved = await step('app_evidence', () => retrieveAppEvidence(ctx, task, [task.title, ...p.facts.map((f) => f.value)].join('\n')));
  const enriched = { ...p, sources: [...p.sources, ...retrieved.sources] };
  const composed = await step('compose', () => composeStep(ctx, run, task, enriched));
  const saved = await step('save_version', async () => {
    // 저장 뒤 체크포인트 전에 죽었으면 그 판을 다시 쓴다 — 같은 실행이 판을 두 번 만들지 않는다
    const existing = await ctx.store.getVersionByRun(task.id, run.id);
    if (existing) return { versionId: existing.id, version: existing.version };
    const merged = mergeGenerated(p.fields, composed.values as Record<string, { value: string; evidenceIds?: string[] }>, { origin: 'ai' });
    const v = await ctx.store.saveVersion({
      taskId: task.id,
      organizationId: task.organization_id,
      baseVersion: run.base_version,
      fields: merged.fields,
      templateVersionId: p.templateVersionId,
      origin: 'generate',
      reason: composed.mode === 'mock' ? '시험 모드로 초안 생성' : '초안 생성',
      actorId: run.requested_by,
      runId: run.id,
      sourceIds: p.sourceIds,
      content: { appEvidence: retrieved.sources },
    });
    return { versionId: v.id, version: v.version };
  });
  const review = await step('review', async () => {
    const v = (await ctx.store.getVersion(saved.versionId, task.organization_id))!;
    const items = computeReviewItems({
      workflowKey: task.workflow_key,
      fields: normalizeStoredFields(v.fields),
      missing: [
        ...(composed.missing as { fieldId: string; reason: string }[]),
        // 직원이 정할 칸이 비었으면 알린다(AI가 채우지 않는다)
        ...normalizeStoredFields(v.fields)
          .filter((f) => getWorkflowImpl(task.workflow_key)!.humanOnlyLabels.includes(f.label) && !f.value.trim())
          .map((f) => ({ fieldId: f.id, reason: '직원이 정하는 칸입니다(AI가 채우지 않음). 해당이 없으면 비워 두세요.' })),
      ],
      knownText: [...p.facts.map((f) => f.value), ...enriched.sources.map((s) => s.text)].join('\n'),
      testMode: composed.mode === 'mock',
    });
    await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, items);
    return { blocking: items.filter((i) => i.severity === 'blocking').length, warning: items.filter((i) => i.severity === 'warning').length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, saved.versionId));
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  return { versionId: saved.versionId, version: saved.version, artifactId: file.artifactId, review, mode: composed.mode };
}

/** 직접 수정·복구·후보 적용으로 생긴 판의 파일 만들기 */
async function opPackage(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  const versionId = typeof run.payload.versionId === 'string' ? run.payload.versionId : run.input_document_version_id;
  if (!versionId) throw new WorkError('INVALID_INPUT', '파일을 만들 판이 없습니다.');
  const v = await ctx.store.getVersion(versionId, task.organization_id);
  if (!v || v.task_id !== task.id) throw new WorkError('NOT_FOUND', '판을 찾을 수 없습니다.', 404);
  // 처음 만든(generate) 판의 파일만 다시 만들 때(retryFiles)는 그 실행이 정한 확인 사항(AI 숫자 대조 포함)을 그대로 둔다
  if (v.origin !== 'generate') await step('review', async () => {
    const result = (v.content as { result?: CollectionResult } | null)?.result;
    const currentize = (v.content as { currentize?: CurrentizeContent } | null)?.currentize;
    if (currentize?.schema === 'currentize/1') {
      // 현행화 판(복구 등)은 그 판에 저장된 변경 목록의 확인 사항을 그대로 다시 건다
      const items = currentizeReviewItems(currentize);
      await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, items);
      return { count: items.length };
    }
    const settled = (v.content as { settlement?: SettlementResult } | null)?.settlement;
    if (settled?.schema === 'settlement/1') {
      await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, settled.review.map((r) => ({ ...r, field_ids: [] })));
      return { count: settled.review.length };
    }
    if (result?.schema === 'collection/1') {
      // 취합 판(복구 등)은 그 판에 저장된 계산 결과의 확인 사항을 그대로 다시 건다
      await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, result.review.map((r) => ({ ...r, field_ids: [] })));
      return { count: result.review.length };
    }
    const items = computeReviewItems({ workflowKey: task.workflow_key, fields: normalizeStoredFields(v.fields), missing: [], knownText: '', testMode: false });
    // 규정 판은 그 판에 저장한 근거 판정(유보·제외·시행일 미확인)을 다시 건다 — 직원이 칸을 고쳐도 근거가 바뀐 것은 아니다
    const reg = (v.content as { regulations?: RegulationContent } | null)?.regulations;
    const itemsContent = (v.content as { items?: ItemsContent } | null)?.items;
    const qaContent = (v.content as { qa?: QaContent } | null)?.qa;
    // 직접 수정한 판은 AI 숫자 대조 대상이 아니다(직원 글) — 필수 칸·자리 표시만 다시 본다
    await ctx.store.replaceReviewItems(task.id, task.organization_id, v.id, [...items.filter((i) => i.code !== 'UNVERIFIED_NUMBER'), ...(reg?.review ?? []), ...(itemsContent?.review ?? []), ...(qaContent?.review ?? [])]);
    return { count: items.length };
  });
  const file = await step('file', () => buildFileStep(ctx, run, task, v.id));
  return { versionId: v.id, version: v.version, artifactId: file.artifactId };
}

/** AI 수정 후보 — 선택한 칸만, 잠긴 칸은 빼고. 판을 만들지 않는다(직원이 적용할 때 만든다) */
async function opRevise(ctx: WorkContext, run: WorkRunRow, task: WorkTaskRow, step: StepFn) {
  const proposalId = typeof run.payload.proposalId === 'string' ? run.payload.proposalId : null;
  const proposal = proposalId ? await ctx.store.getProposal(proposalId, task.organization_id) : null;
  if (!proposal || proposal.task_id !== task.id) throw new WorkError('NOT_FOUND', '수정 요청을 찾을 수 없습니다.', 404);
  const p = await step('prepare', () => prepareFields(ctx, task));
  const current = await ctx.store.getVersion(task.current_document_version_id ?? '', task.organization_id);
  if (!current || current.version !== proposal.base_version) {
    await ctx.store.updateProposal(proposal.id, task.organization_id, { status: 'stale' });
    throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌어 수정 후보를 만들지 않았습니다. 다시 요청해 주세요.', 409);
  }
  const fields = normalizeStoredFields(current.fields);
  // 규정 메모를 고칠 때는 그 판이 찾은 근거를 원자료로 준다(근거 밖 내용을 새로 지어내지 않게)
  const reg = (current.content as { regulations?: RegulationContent } | null)?.regulations;
  if (reg) p.sources = [...p.sources, ...reg.evidence.filter((e) => isUsable(e.applicability)).map((e) => ({ id: e.id, name: `${e.title}${e.location ? ` ${e.location}` : ''}`, text: e.text }))];
  const appEvidence = storedAppEvidence(current.content);
  p.sources = [...p.sources, ...appEvidence];
  const targets = proposal.field_ids.filter((id) => fields.some((f) => f.id === id && !f.locked && isDocumentAppTarget(task.workflow_key, f.label)));
  if (!targets.length) throw new WorkError('INVALID_INPUT', '선택한 칸은 AI로 수정할 수 없습니다. 잠금과 앱의 수정 가능 범위를 확인해 주세요.', 422);
  const composed = await step('compose', () => composeStep(ctx, run, task, { ...p, fields }, proposal.instruction, targets));
  const values = composed.values as Record<string, { value: string }>;
  const diff = targets
    .map((id) => ({ fieldId: id, before: fields.find((f) => f.id === id)!.value, after: values[id]?.value ?? '' }))
    .filter((d) => d.after && d.after !== d.before);
  await ctx.store.updateProposal(proposal.id, task.organization_id, { status: 'ready', proposal: diff, run_id: run.id });
  return { proposalId: proposal.id, changes: diff.length };
}
