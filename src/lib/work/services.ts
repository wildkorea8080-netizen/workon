import { storedAppEvidence } from './app-evidence';
// src/lib/work/services.ts
import { createHash } from 'crypto';
import type { WorkContext } from './context';
import { taskAccess, type TaskAccess } from './access';
import { getWorkflow, isWorkflowKey, CATALOG_VERSION } from './catalog';
import { getWorkflowImpl, summarizeWorkflows, definitionFor, outputKeysOf, requiredOutputKeysOf } from './workflows';
import { checkForm } from './workflows/form';
import { applyPatches, cleanFieldValue, mergeGenerated, normalizeStoredFields, parsePatches } from './documents/fields';
import { MAX_SLOT_TEXT } from '@/lib/doc-fill';
import { acknowledgeChange, applyUserEdit, changeEditBlock, type CurrentizeContent } from './workflows/currentize/plan';
import { CHANGE_LOG_KEY } from './workflows/currentize/output';
import { ensureBuiltinTemplateVersion, templateLabel } from './documents/templates';
import { BUILTIN_TEMPLATES } from '@/lib/builtin-templates';
import { satisfiesFileSet } from './file-sets';
import { fileNamePattern, normalizeFileQuery } from '@/lib/file-search';
import { cleanDueDate, dueDateText, dueSoonUntil } from './due-date';
import { kstDay } from '@/lib/kst-time';
import { disabledWorkflows } from './admin';
import type { RegulationContent, ItemsContent, QaContent } from './runs/executor';
import { ITEMS_WORKFLOWS, type ItemsWorkflowKey } from './workflows/items/specs';
import { applyItemEdit, itemsReview, parseItemEdit } from './workflows/items/edit';
import type { SettlementResult } from './workflows/settlement/reconcile';
import type { QaResult } from './workflows/qa/verify';
import { artifactDto } from './artifacts';
import { sourceDto, copyArtifactToSource, copyBytesToSource } from './sources';
import { WorkError, type WorkActor, type MemberRole, type WorkTaskRow, type WorkRunRow, type DocumentField } from './types';
import type { TemplateVersionRow } from './store/types';

/**
 * 업무 서비스 — 라우트가 부르는 입구. **모든 입구가 여기서 권한을 다시 본다**(access.ts).
 * 권한이 없으면 내용을 드러내지 않는다: 읽을 수 없으면 404, 읽을 수 있지만 바꿀 수 없으면 403.
 */
export const DOWNLOAD_URL_TTL_SECONDS = 60;

export async function loadTask(ctx: WorkContext, actor: WorkActor, taskId: string, need: 'read' | 'edit' | 'review' | 'download' = 'read') {
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);
  const task = await ctx.store.getTask(taskId, actor.organizationId);
  if (!task) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);
  const members = await ctx.store.getMembers(task.id);
  const access = taskAccess(task, actor, members);
  if (!access.read) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);
  if (need !== 'read' && !access[need]) {
    // 보관한 작업은 읽기·내려받기만 — 권한이 없는 것이 아니라 보관 때문임을 알린다(2026-12-06)
    if (task.status === 'archived' && need !== 'download') throw new WorkError('INVALID_INPUT', '보관한 작업입니다. 고치려면 먼저 보관을 풀어 주세요.', 409);
    throw new WorkError('FORBIDDEN', '이 작업을 바꿀 권한이 없습니다.', 403);
  }
  return { task, access };
}

/** 보관하지 않은 상태 전부 — 내 작업함의 '전체'는 보관한 작업을 빼고 본다 */
const UNARCHIVED_STATUSES = ['draft', 'ready', 'processing', 'needs_review', 'approved', 'completed'];

async function requireNewTasksEnabled(ctx: WorkContext, actor: WorkActor) {
  const s = await ctx.store.getOrgSettings(actor.organizationId);
  if (!s.newTasksEnabled) throw new WorkError('FEATURE_DISABLED', '이 기관은 아직 새 업무 작업을 쓸 수 없습니다. 기관 관리자에게 문의하세요.', 403);
}

function hashPayload(v: unknown): string {
  return createHash('sha256').update(JSON.stringify(v)).digest('hex');
}

function cleanKey(key: unknown): string {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(key)) throw new WorkError('INVALID_INPUT', '요청 번호(Idempotency-Key)가 올바르지 않습니다.');
  return key;
}

export async function listWorkflowsForActor(ctx: WorkContext, actor: WorkActor) {
  const [settings, off] = await Promise.all([ctx.store.getOrgSettings(actor.organizationId), disabledWorkflows(ctx, actor.organizationId)]);
  // 기관 관리자가 끈 업무는 목록에 남기되 시작할 수 없게(이미 만든 작업은 그대로 열린다)
  const workflows = summarizeWorkflows().map((w) => (off.has(w.key) && w.available ? { ...w, available: false, reason: '기관에서 이 업무를 쓰지 않도록 설정했습니다.' } : w));
  return { settings, workflows };
}

export async function listTemplates(ctx: WorkContext, actor: WorkActor) {
  // 표준 양식은 파일이 있으면 판 행을 맞춰 둔다(없으면 '준비 안 됨'으로)
  const builtin: { ref: string; name: string; status: string; label: string; id: string | null; reason: string | null }[] = [];
  for (const ref of BUILTIN_TEMPLATES.map((t) => t.ref)) {
    try {
      const tv = await ensureBuiltinTemplateVersion(ctx.store, ref);
      builtin.push({ ref, name: tv.name, status: tv.status, label: templateLabel(tv), id: tv.id, reason: null });
    } catch (e) {
      builtin.push({ ref, name: ref, status: 'missing', label: '파일 없음', id: null, reason: e instanceof WorkError ? e.message : '불러오지 못함' });
    }
  }
  const org = (await ctx.store.listTemplateVersions(actor.organizationId)).filter((t) => t.organization_id);
  return { builtin, organization: org.map(templateDto) };
}

export function templateDto(t: TemplateVersionRow) {
  return {
    id: t.id,
    name: t.name,
    source: t.source,
    format: t.format,
    version: t.version,
    status: t.status,
    label: templateLabel(t),
    supported: t.supported,
    fieldCount: t.manifest.slots?.length ?? 0,
    verified: t.verification ? true : false,
  };
}

export interface CreateTaskInput {
  workflowKey: unknown;
  title: unknown;
  form?: unknown;
  templateVersionId?: unknown;
  dueDate?: unknown;
  agentId?: unknown;
  documentScope?: unknown;
}

export async function createTask(ctx: WorkContext, actor: WorkActor, input: CreateTaskInput): Promise<WorkTaskRow> {
  await requireNewTasksEnabled(ctx, actor);
  if (!isWorkflowKey(input.workflowKey)) throw new WorkError('INVALID_INPUT', '알 수 없는 업무입니다.');
  const impl = getWorkflowImpl(input.workflowKey);
  if (!impl) throw new WorkError('WORKFLOW_NOT_READY', '이 업무는 아직 준비 중입니다.', 409);
  if ((await disabledWorkflows(ctx, actor.organizationId)).has(input.workflowKey)) throw new WorkError('FEATURE_DISABLED', '기관에서 이 업무를 쓰지 않도록 설정했습니다. 기관 관리자에게 문의하세요.', 403);
  const def = getWorkflow(input.workflowKey)!;
  const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (!title || title.length > 200) throw new WorkError('INVALID_INPUT', '작업 제목을 1~200자로 적어 주세요.');
  // 업무 입력에 '제목'이 있으면 작업 제목과 같은 값이다(따로 두 번 적게 하지 않는다)
  const rawForm = { ...((input.form ?? {}) as Record<string, unknown>) };
  if (def.inputs.some((i) => i.key === 'title') && !rawForm.title) rawForm.title = title;
  const due = cleanDueDate(input.dueDate);
  if (due === 'invalid') throw new WorkError('INVALID_INPUT', '기한을 YYYY-MM-DD 꼴의 있는 날로 적어 주세요.');
  const dueDate = due ?? null;

  let app: import('./app-binding').WorkAppSnapshot | null = null;
  if (input.agentId != null && input.agentId !== '') {
    if (typeof input.agentId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.agentId)) throw new WorkError('INVALID_INPUT', '비서 선택이 올바르지 않습니다.');
    if (impl.kind === 'collection' || impl.kind === 'settlement') throw new WorkError('INVALID_INPUT', '이 업무는 비서 지침 없이 프로그램으로 계산합니다.');
    if (!ctx.loadAppSnapshot) throw new WorkError('WORKFLOW_NOT_READY', '비서 연결이 준비되지 않았습니다.', 409);
    app = await ctx.loadAppSnapshot(actor, input.agentId);
  }

  if (input.documentScope != null && input.documentScope !== 'default') {
    if (input.documentScope !== 'selected-agent' || !['regulations', 'report', 'reply'].includes(input.workflowKey) || !app?.documentSearchEligible) {
      throw new WorkError('INVALID_INPUT', '문서 검색이 설정된 공개 공식 비서를 규정 확인·보고서·회신 업무에서 선택해 주세요.');
    }
    app = { ...app, documentScope: 'selected-agent' };
  }

  // 양식이 있는 업무만 양식을 고른다(취합·접수는 양식 없이 엑셀을 만든다)
  let tv: TemplateVersionRow | null = null;
  if (impl.defaultTemplateRef) {
    if (typeof input.templateVersionId === 'string' && input.templateVersionId) {
      const found = await ctx.store.getTemplateVersion(input.templateVersionId, actor.organizationId);
      if (!found || found.status === 'retired') throw new WorkError('TEMPLATE_MISSING', '고른 양식을 쓸 수 없습니다.', 404);
      tv = found;
    } else {
      tv = await ensureBuiltinTemplateVersion(ctx.store, impl.defaultTemplateRef!);
    }
    if (tv.status === 'draft') throw new WorkError('TEMPLATE_UNSUPPORTED', '이 양식은 아직 검증 전이라 쓸 수 없습니다.', 409);
  }
  // 양식 입력은 서버가 고른 판으로 정한다(클라이언트가 보낸 값을 그대로 믿지 않는다)
  const form = checkForm(def, tv ? { ...rawForm, templateVersion: tv.id } : rawForm);

  const task = await ctx.store.insertTask({
    ...(app ? { agent_id: app.agentId, app_snapshot: app } : {}),
    organization_id: actor.organizationId,
    department_id: actor.departmentId,
    owner_id: actor.userId,
    workflow_key: input.workflowKey,
    workflow_version: CATALOG_VERSION,
    title,
    form: form.values,
    template_version_id: tv?.id ?? null,
    due_date: dueDate,
    status: requiredReady(def, form.missing.length, []) ? 'ready' : 'draft',
  });
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'task.created', details: { workflow_key: task.workflow_key, ...(app ? { agent_id: app.agentId, agent_version: app.version } : {}) } });
  return task;
}

/** 원자료가 읽힌 뒤 — 필수 입력·필수 원자료가 다 있으면 draft → ready(처리 중·검토 단계는 건드리지 않는다) */
export async function refreshReadiness(ctx: WorkContext, task: WorkTaskRow): Promise<void> {
  if (task.status !== 'draft' && task.status !== 'ready') return;
  const def = definitionFor(task.workflow_key);
  const form = checkForm(def, task.form);
  const sources = await ctx.store.listSources(task.id, task.organization_id);
  const next = requiredReady(def, form.missing.length, sources.filter((s) => s.status === 'ready').map((s) => s.purpose)) ? 'ready' : 'draft';
  if (next !== task.status) await ctx.store.setTaskStatus(task.id, task.organization_id, next);
}

/** 필수 폼 입력이 다 있고, 필수 파일 입력마다 그 용도의 읽힌 원자료가 하나 이상이면 ready(정산: 예산·집행 + 증빙 + 기준) */
function requiredReady(def: ReturnType<typeof definitionFor>, missingForm: number, readyPurposes: string[]): boolean {
  const sets = def.inputs.filter((i) => i.type === 'file-set' && i.required);
  return missingForm === 0 && sets.every((i) => readyPurposes.some((p) => satisfiesFileSet(i.key, p)));
}

/** 내 작업함 — `q`가 있으면 제목에 그 글이 든 작업만(2026-12-06, 결과물 화면과 같은 다듬기·LIKE 막기) */
export async function listTasks(ctx: WorkContext, actor: WorkActor, q: { status?: string[]; workflowKey?: string; cursor?: string | null; limit?: number; q?: string | null; dueSoon?: boolean }) {
  let before: { updatedAt: string; id: string } | null = null;
  if (q.cursor) {
    const [updatedAt, id] = Buffer.from(q.cursor, 'base64url').toString('utf8').split('|');
    // 커서 글은 필터 글에 들어간다 — ISO 시각·uuid 꼴만 받는다(2026-11-18 — 예전엔 Date.parse만 봐 다른 글자가 섞일 수 있었다)
    if (updatedAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(updatedAt) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id ?? '') && !Number.isNaN(Date.parse(updatedAt))) before = { updatedAt, id };
  }
  const limit = Math.min(Math.max(q.limit ?? 20, 1), 50);
  const title = normalizeFileQuery(q.q);
  // 상태를 고르지 않으면 보관한 작업은 뺀다(2026-12-06 — 끝난 작업이 쌓여도 '전체'가 진행 중인 일 위주로) — 보관함은 status=archived
  // '기한 임박'(확인할 일 링크) — 끝나지 않은 작업 중 기한이 이틀 안이거나 지난 것
  const status = q.status && q.status.length ? q.status : q.dueSoon ? ['draft', 'ready', 'processing', 'needs_review'] : UNARCHIVED_STATUSES;
  const rows = await ctx.store.listTasks({ organizationId: actor.organizationId, userId: actor.userId, status, workflowKey: q.workflowKey, limit, before, ...(title ? { titlePattern: fileNamePattern(title) } : {}), ...(q.dueSoon ? { dueOnOrBefore: dueSoonUntil(kstDay(ctx.now())) } : {}) });
  const last = rows[rows.length - 1];
  return {
    items: rows.map((t) => taskDto(t, taskAccess(t, actor, t.owner_id === actor.userId ? [] : [{ user_id: actor.userId, role: 'viewer' }]))),
    // 시각은 ISO 꼴로(직결 DB는 Date를 돌려준다 — 받는 쪽이 ISO만 받는다)
    nextCursor: rows.length === limit && last ? Buffer.from(`${cursorTime(last.updated_at)}|${last.id}`).toString('base64url') : null,
  };
}

function cursorTime(v: unknown): string {
  return v instanceof Date ? v.toISOString() : String(v);
}

export function taskDto(t: WorkTaskRow, access: TaskAccess) {
  const def = getWorkflow(t.workflow_key);
  return {
    id: t.id,
    title: t.title,
    workflowKey: t.workflow_key,
    workflowName: def?.name ?? t.workflow_key,
    app: t.app_snapshot ? { agentId: t.app_snapshot.agentId, name: t.app_snapshot.name, version: t.app_snapshot.version, capturedAt: t.app_snapshot.capturedAt, documentScope: t.app_snapshot.documentScope ?? null } : null,
    status: t.status,
    revision: t.revision,
    dueDate: dueDateText(t.due_date),
    form: t.form,
    templateVersionId: t.template_version_id,
    currentDocumentVersionId: t.current_document_version_id,
    currentRunId: t.current_run_id,
    approvedVersionId: t.approved_version_id,
    approvedAt: t.approved_at,
    isOwner: access.isOwner,
    role: access.role,
    access: { edit: access.edit, review: access.review, download: access.download },
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}

export function runDto(r: WorkRunRow) {
  return {
    id: r.id,
    operation: r.operation,
    status: r.status,
    attempt: r.attempt,
    maxAttempts: r.max_attempts,
    error: r.error ? { code: r.error.code, message: r.error.safeMessage, retryable: r.error.retryable } : null,
    result: r.result,
    cancelRequested: Boolean(r.cancel_requested_at),
    createdAt: r.created_at,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  };
}

export async function getTaskDetail(ctx: WorkContext, actor: WorkActor, taskId: string) {
  const { task, access } = await loadTask(ctx, actor, taskId);
  const def = definitionFor(task.workflow_key);
  const [version, artifacts, sources, currentRun, activeRun, tv] = await Promise.all([
    task.current_document_version_id ? ctx.store.getVersion(task.current_document_version_id, task.organization_id) : null,
    ctx.store.listArtifacts(task.id, task.organization_id),
    ctx.store.listSources(task.id, task.organization_id),
    task.current_run_id ? ctx.store.getRun(task.current_run_id, task.organization_id) : null,
    ctx.store.getActiveRun(task.id, task.organization_id),
    task.template_version_id ? ctx.store.getTemplateVersion(task.template_version_id, task.organization_id) : null,
  ]);
  // 지금 판에 빠진 결과 파일 — 처리 중이 아니면 '파일만 다시 만들기'를 보인다(retryFiles)
  const filesMissing = version && !activeRun ? missingOutputKeys(task, version.id, version.content, artifacts) : [];
  // 끝내 실패한 그 판의 파일 만들기 — 예전엔 마지막 '초안 만들기' 결과만 보여 이 실패가 화면에 없었다
  const failedPackage = filesMissing.length && version ? await ctx.store.getLatestRunForVersion(task.id, task.organization_id, 'package', version.id) : null;
  // 끝나지 않은 실행(저장·복구가 건 파일 만들기 포함)이 먼저, 그다음 지금 판의 실패한 파일 만들기, 없으면 마지막 '파일 만들기' 결과
  const run = activeRun ?? (failedPackage?.status === 'failed' ? failedPackage : currentRun);
  const review = version ? await ctx.store.listReviewItems(version.id, task.organization_id) : [];
  // 지금 판의 결과 파일 — 주 결과가 먼저(머리의 '내려받기'가 주 결과를 가리키게), 그다음 함께 만든 파일 순
  const currentize = (version?.content as { currentize?: CurrentizeContent } | null)?.currentize;
  const order = (() => {
    const impl = getWorkflowImpl(task.workflow_key);
    if (!impl) return [];
    // 현행화 판은 작년 파일을 고친 주 결과 + 변경 내역표(buildFileStep과 같은 목록)
    return currentize?.schema === 'currentize/1' ? [impl.documentOutputKey, CHANGE_LOG_KEY] : outputKeysOf(impl);
  })();
  const rank = (k: string) => (order.indexOf(k) < 0 ? order.length : order.indexOf(k));
  const currentArtifacts = version ? artifacts.filter((a) => a.document_version_id === version.id).sort((x, y) => rank(x.output_key) - rank(y.output_key)) : [];
  return {
    task: taskDto(task, access),
    kind: getWorkflowImpl(task.workflow_key)?.kind ?? 'document',
    workflow: {
      key: def.key,
      name: def.name,
      purpose: def.purpose,
      inputs: def.inputs,
      outputs: def.outputs,
      scopeNote: def.scopeNote,
      validationRules: def.validationRules,
      // 작년 파일을 올리면 현행화하는 업무인가 — 아니면 작업실이 작년 파일 올리기를 숨긴다(실행기도 작년 파일을 읽지 않는다)
      currentizes: Boolean(getWorkflowImpl(task.workflow_key)?.usesCurrentizeWhenPrior),
    },
    template: tv ? templateDto(tv) : null,
    version: version
      ? {
          id: version.id,
          version: version.version,
          origin: version.origin,
          changeReason: version.change_reason,
          createdAt: version.created_at,
          fields: normalizeStoredFields(version.fields),
          // 취합 결과(부서·합계·원본 대응) — 원자료 저장 경로는 없다
          collection: (version.content as { result?: unknown } | null)?.result ?? null,
          // 규정 확인 — 그 판이 찾은 근거·적용 판정·유보(보관함·파일 이름 앞부분 없음)
          appEvidence: storedAppEvidence(version.content),
          regulations: regulationsDto((version.content as { regulations?: RegulationContent } | null)?.regulations),
          // 뽑은 항목(접수·회의·인수인계) — 원문 인용·확인 표시 그대로
          items: itemsDto((version.content as { items?: ItemsContent } | null)?.items, task.workflow_key),
          // 대사 결과(거래·증빙·잔액) — 원자료 경로 없음
          settlement: (version.content as { settlement?: SettlementResult } | null)?.settlement ?? null,
          // 질문별 답변(근거·확인 표시)
          qa: ((version.content as { qa?: QaContent } | null)?.qa?.result as QaResult | undefined) ?? null,
          // 현행화 — 변경 목록(작년 글·올해 글·위치)·인용 대조(직원 자신의 파일 글이라 감출 것 없음)
          currentize: currentizeDto(currentize, (version.content as { currentizeWarnings?: unknown } | null)?.currentizeWarnings),
        }
      : null,
    review: review.map((r) => ({ id: r.id, severity: r.severity, code: r.code, message: r.message, fieldIds: r.field_ids, state: r.state, resolutionNote: r.resolution_note })),
    artifacts: artifacts.map((a) => ({ ...artifactDto(a), current: Boolean(version && a.document_version_id === version.id) })),
    currentArtifacts: currentArtifacts.map(artifactDto),
    sources: sources.filter((s) => s.status !== 'failed' || s.failure_reason).map(sourceDto),
    run: run ? runDto(run) : null,
    filesMissing,
    generatorMode: ctx.generatorMode,
    // 실제로 만드는 결과 파일 키(카탈로그 outputs 중 구현된 것 — 선택 산출물을 아직 안 만들면 빠진다)
    producedOutputs: order,
  };
}

function currentizeDto(c: CurrentizeContent | undefined, warnings: unknown) {
  if (!c || c.schema !== 'currentize/1') return null;
  return {
    schema: c.schema,
    priorSourceId: c.priorSourceId,
    priorSha256: c.priorSha256,
    fromYear: c.fromYear,
    toYear: c.toYear,
    changes: c.changes.map((x) => ({ id: x.id, segmentId: x.segmentId, kind: x.kind, before: x.before, after: x.after, status: x.status, basis: x.basis, note: x.note, location: x.location ?? null })),
    citations: c.citations,
    truncated: c.truncated,
    costStopped: c.costStopped,
    mode: c.mode,
    warnings: Array.isArray(warnings) ? warnings.filter((w): w is string => typeof w === 'string') : [],
  };
}

function itemsDto(c: ItemsContent | undefined, workflowKey: string) {
  if (!c || c.schema !== 'items/1') return null;
  return {
    name: c.name,
    columns: c.columns,
    typeLabel: c.typeLabel,
    // 구분 선택지 — 직원이 항목을 고칠 때(editItems)
    typeOptions: [...(ITEMS_WORKFLOWS[workflowKey as ItemsWorkflowKey]?.spec.typeColumn.options ?? [])],
    items: c.items.map((i) => ({ id: i.id, type: i.type, values: i.values, sourceName: i.sourceName, quote: i.quote, flags: i.flags, notes: i.notes })),
    meta: c.meta,
    extra: c.extra ?? null,
  };
}

function regulationsDto(c: RegulationContent | undefined) {
  if (!c || c.schema !== 'regulations/1') return null;
  return {
    basisDate: c.basisDate,
    mode: c.mode,
    unavailable: c.unavailable,
    findings: c.outcome.findings,
    reservations: c.outcome.reservations,
    evidence: c.evidence.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      location: e.location,
      effectiveDate: e.effectiveDate,
      editionYear: e.editionYear,
      applicability: e.applicability,
      note: e.note,
      text: e.text,
      url: e.url && /^https:\/\/www\.law\.go\.kr\//.test(e.url) ? e.url : null,
    })),
  };
}

export async function updateTaskMeta(ctx: WorkContext, actor: WorkActor, taskId: string, input: { revision: unknown; title?: unknown; dueDate?: unknown; form?: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (typeof input.revision !== 'number') throw new WorkError('INVALID_INPUT', 'revision이 필요합니다.');
  if (task.status === 'processing') throw new WorkError('VERSION_CONFLICT', '처리 중에는 입력을 바꿀 수 없습니다.', 409);
  const patch: Partial<WorkTaskRow> = {};
  if (input.title !== undefined) {
    const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
    if (!title || title.length > 200) throw new WorkError('INVALID_INPUT', '작업 제목을 1~200자로 적어 주세요.');
    patch.title = title;
    const def = definitionFor(task.workflow_key);
    if (def.inputs.some((i) => i.key === 'title') && input.form === undefined) patch.form = { ...task.form, title };
  }
  const due = cleanDueDate(input.dueDate);
  if (due === 'invalid') throw new WorkError('INVALID_INPUT', '기한을 YYYY-MM-DD 꼴의 있는 날로 적어 주세요.');
  if (due !== undefined) patch.due_date = due;
  if (input.form !== undefined) {
    const def = definitionFor(task.workflow_key);
    const { templateVersion: _ignored, ...rest } = (input.form ?? {}) as Record<string, unknown>;
    // 양식은 작업을 만들 때 고정된다 — 폼으로 바꾸지 않고 작업의 양식 판을 그대로 둔다
    const form = checkForm(def, task.template_version_id ? { ...rest, templateVersion: task.template_version_id } : rest);
    patch.form = task.template_version_id ? { ...form.values, templateVersion: task.template_version_id } : form.values;
    const sources = await ctx.store.listSources(task.id, task.organization_id);
    if (task.status === 'draft' || task.status === 'ready') {
      patch.status = requiredReady(def, form.missing.length, sources.filter((s) => s.status === 'ready').map((s) => s.purpose)) ? 'ready' : 'draft';
    }
  }
  const updated = await ctx.store.updateTaskIfRevision(task.id, task.organization_id, input.revision, patch);
  if (!updated) throw new WorkError('VERSION_CONFLICT', '그 사이 작업이 바뀌었습니다. 새로고침한 뒤 다시 저장해 주세요.', 409);
  // 제목 바꾸기(2026-12-06 — 작업실 '이름 바꾸기') — 제목은 결과 파일 이름에 들어가므로 바꾼 사실을 남긴다(제목 글은 싣지 않음)
  if (patch.title !== undefined && patch.title !== task.title) {
    await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'task.renamed', details: {} });
  }
  return updated;
}

async function currentVersionNumber(ctx: WorkContext, task: WorkTaskRow): Promise<{ number: number; id: string | null; fields: DocumentField[]; content: Record<string, unknown> | null }> {
  if (!task.current_document_version_id) return { number: 0, id: null, fields: [], content: null };
  const v = await ctx.store.getVersion(task.current_document_version_id, task.organization_id);
  return { number: v?.version ?? 0, id: v?.id ?? null, fields: normalizeStoredFields(v?.fields), content: (v?.content as Record<string, unknown> | null) ?? null };
}

/** 칸만 고친 새 판이 이어 받는 내용 — 규정 판의 근거·판정(무엇을 보고 썼나)은 칸을 고쳐도 그대로다 */
function carriedContent(content: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!content) return null;
  if ('regulations' in content) return { regulations: content.regulations };
  if ('items' in content) return { items: content.items };
  if ('qa' in content) return { qa: content.qa, appEvidence: storedAppEvidence(content) };
  if ('appEvidence' in content) return { appEvidence: storedAppEvidence(content) };
  // 현행화 판은 칸이 없고 변경 목록이 곧 문서다 — 다른 수정 길이 판을 이어도 잃지 않게
  if ('currentize' in content) return { currentize: content.currentize, currentizeWarnings: content.currentizeWarnings ?? [] };
  return null;
}

/** '파일 만들기' — 초안 생성 실행. 같은 요청 번호면 같은 실행(연속 클릭 — A11) */
export async function requestGenerate(ctx: WorkContext, actor: WorkActor, taskId: string, input: { baseVersion: unknown; idempotencyKey: unknown; decisions?: unknown }) {
  await requireNewTasksEnabled(ctx, actor);
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  const key = cleanKey(input.idempotencyKey);
  const cur = await currentVersionNumber(ctx, task);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 새로고침해 주세요.', 409, { currentVersion: cur.number });
  const def = definitionFor(task.workflow_key);
  const form = checkForm(def, task.form);
  if (form.missing.length) throw new WorkError('REQUIRED_INPUT_MISSING', `필수 입력을 먼저 채워 주세요: ${form.missing.map((m) => m.label).join(', ')}`, 422, { missing: form.missing.map((m) => m.key) });
  if (def.inputs.some((i) => i.type === 'file-set' && i.required)) {
    const ready = (await ctx.store.listSources(task.id, task.organization_id)).filter((s) => s.status === 'ready');
    if (!ready.length) throw new WorkError('REQUIRED_INPUT_MISSING', '읽힌 원자료가 없습니다. 원자료를 먼저 올려 주세요.', 422);
  }
  // 취합의 직원 결정(중복 포함·제외·단위·잠정 승인)은 실행 내용에 실어 실행기가 다시 검사한다
  const decisions = input.decisions !== undefined && input.decisions !== null && typeof input.decisions === 'object' ? input.decisions : undefined;
  const payload = { operation: 'generate', baseVersion: cur.number, form: task.form, template: task.template_version_id, revision: task.revision, ...(decisions ? { decisions } : {}) };
  const { run, created } = await ctx.store.enqueueRun({
    taskId: task.id,
    organizationId: task.organization_id,
    operation: 'generate',
    idempotencyKey: key,
    payload,
    payloadHash: hashPayload(payload),
    baseVersion: cur.number,
    inputVersionId: cur.id,
    requestedBy: actor.userId,
  });
  if (created) await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'run.generate.requested', details: { run_id: run.id } });
  return { run: runDto(run), created };
}

async function enqueuePackage(ctx: WorkContext, task: WorkTaskRow, versionId: string, userId: string) {
  const payload = { operation: 'package', versionId };
  const { run } = await ctx.store.enqueueRun({
    taskId: task.id,
    organizationId: task.organization_id,
    operation: 'package',
    idempotencyKey: `pkg-${versionId}`,
    payload,
    payloadHash: hashPayload(payload),
    baseVersion: 0,
    inputVersionId: versionId,
    requestedBy: userId,
  });
  return run;
}

/** 검토 완료가 요구하는 결과 파일 키 — 선택 산출물은 빼고, 현행화 판은 주 결과 + 변경 내역표(파일 만들기와 같은 목록) */
function requiredKeysFor(task: WorkTaskRow, content: unknown): string[] {
  const impl = getWorkflowImpl(task.workflow_key);
  if (!impl) return [];
  const currentize = (content as { currentize?: CurrentizeContent } | null)?.currentize;
  return currentize?.schema === 'currentize/1' ? [impl.documentOutputKey, CHANGE_LOG_KEY] : requiredOutputKeysOf(impl);
}

/** 지금 판에 아직 없는 결과 파일 키 */
function missingOutputKeys(task: WorkTaskRow, versionId: string, content: unknown, artifacts: { document_version_id: string; output_key: string; validation_status: string }[]): string[] {
  return requiredKeysFor(task, content).filter((k) => !artifacts.some((a) => a.document_version_id === versionId && a.output_key === k && a.validation_status === 'valid'));
}

/**
 * 결과 파일만 다시 만들기(2026-12-06) — 직접 수정·AI 수정 적용·복구 뒤의 파일 만들기(package)는 요청 번호가 `pkg-{판 id}` 하나라
 * 그 실행이 끝내 실패하면 같은 판의 파일을 다시 걸 길이 없었고(같은 번호는 그 실패한 실행을 돌려줌), 실패도 화면에 보이지 않았다 —
 * 지금 판에 파일이 없어 내려받기·검토 완료가 막힌 채 남았다. 지금 판에 빠진 결과 파일이 있을 때만, 처리 중인 실행이 없을 때만,
 * 모델을 부르지 않는 파일 만들기를 새 요청 번호로 다시 건다. 처음 만든(generate) 판의 확인 사항은 그 실행이 정한 그대로 둔다(opPackage).
 */
export async function retryFiles(ctx: WorkContext, actor: WorkActor, taskId: string, input: { baseVersion: unknown; idempotencyKey: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  const key = cleanKey(input.idempotencyKey);
  if (typeof input.baseVersion !== 'number') throw new WorkError('INVALID_INPUT', 'baseVersion이 필요합니다.');
  if (task.status === 'archived') throw new WorkError('INVALID_INPUT', '보관된 작업은 바꿀 수 없습니다.', 409);
  const cur = await currentVersionNumber(ctx, task);
  if (!cur.id) throw new WorkError('INVALID_INPUT', '아직 만든 문서가 없습니다. 먼저 초안을 만들어 주세요.', 409);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 새로고침해 주세요.', 409, { currentVersion: cur.number });
  const [artifacts, active] = await Promise.all([ctx.store.listArtifacts(task.id, task.organization_id), ctx.store.getActiveRun(task.id, task.organization_id)]);
  const missing = missingOutputKeys(task, cur.id, cur.content, artifacts);
  if (!missing.length) return { run: null, unchanged: true };
  const idempotencyKey = `pkg-r-${key}`.slice(0, 128);
  // 같은 요청 번호(연속 클릭)는 그 실행을 그대로 돌려준다
  if (active?.operation === 'package' && active.idempotency_key === idempotencyKey) return { run: runDto(active), unchanged: false };
  if (active) throw new WorkError('INVALID_INPUT', '지금 처리 중인 실행이 있습니다. 끝난 뒤 다시 시도해 주세요.', 409);
  const payload = { operation: 'package', versionId: cur.id, retry: key };
  const { run, created } = await ctx.store.enqueueRun({
    taskId: task.id,
    organizationId: task.organization_id,
    operation: 'package',
    idempotencyKey,
    payload,
    payloadHash: hashPayload(payload),
    baseVersion: 0,
    inputVersionId: cur.id,
    requestedBy: actor.userId,
  });
  if (created) await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'run.package.retried', details: { run_id: run.id, missing } });
  return { run: runDto(run), unchanged: false };
}

/** 직접 수정 — 기준 판이 지금 판이어야 한다(아니면 409·최신 판 번호). 새 판 → 파일 만들기 실행 */
export async function saveDocument(ctx: WorkContext, actor: WorkActor, taskId: string, input: { baseVersion: unknown; patches: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (typeof input.baseVersion !== 'number') throw new WorkError('INVALID_INPUT', 'baseVersion이 필요합니다.');
  const patches = parsePatches(input.patches);
  const cur = await currentVersionNumber(ctx, task);
  if (!cur.id) throw new WorkError('INVALID_INPUT', '아직 만든 문서가 없습니다. 먼저 파일을 만들어 주세요.', 409);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 최신 판을 불러온 뒤 다시 저장해 주세요.', 409, { currentVersion: cur.number });
  const applied = applyPatches(cur.fields, patches);
  if (!applied) return { version: null, run: null, unchanged: true };
  const v = await ctx.store.saveVersion({
    taskId: task.id,
    organizationId: task.organization_id,
    baseVersion: cur.number,
    fields: applied.fields,
    content: carriedContent(cur.content),
    templateVersionId: task.template_version_id,
    origin: 'edit',
    reason: `직접 수정: ${applied.fields.filter((f) => applied.changed.includes(f.id)).map((f) => f.label).join(', ')}`.slice(0, 500),
    actorId: actor.userId,
    runId: null,
    sourceIds: [],
  });
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  const run = await enqueuePackage(ctx, task, v.id, actor.userId);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'document.edited', details: { version: v.version, fields: applied.changed } });
  return { version: { id: v.id, version: v.version }, run: runDto(run), unchanged: false };
}

/**
 * 현행화 판의 변경 하나에 직원이 올해 글을 넣는다(작업실 '대조' 보기) — 확인 필요에 올해 글, 제안 받아들이기, 바꿈 고치기.
 * `acknowledge: true`(올해 글 없이)면 확인 필요를 '확인함'으로 닫는다 — 파일은 바뀌지 않고(올해 글 = 작년 글) 검토 완료를 막지 않게 된다.
 * 기준 판이 지금 판이어야 한다(아니면 409). 한 문단의 직원 글은 한 줄뿐이다 — 규칙은 applyUserEdit(plan.ts). 새 판 → 파일 만들기 실행.
 */
export async function applyChangeEdit(ctx: WorkContext, actor: WorkActor, taskId: string, input: { baseVersion: unknown; changeId: unknown; after?: unknown; acknowledge?: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (typeof input.baseVersion !== 'number') throw new WorkError('INVALID_INPUT', 'baseVersion이 필요합니다.');
  const cur = await currentVersionNumber(ctx, task);
  if (!cur.id) throw new WorkError('INVALID_INPUT', '아직 만든 문서가 없습니다. 먼저 파일을 만들어 주세요.', 409);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 최신 판을 불러온 뒤 다시 저장해 주세요.', 409, { currentVersion: cur.number });
  const content = (cur.content as { currentize?: CurrentizeContent } | null)?.currentize;
  if (content?.schema !== 'currentize/1') throw new WorkError('INVALID_INPUT', '작년 문서를 현행화한 판이 아닙니다.');
  const change = typeof input.changeId === 'string' ? content.changes.find((c) => c.id === input.changeId) : undefined;
  if (!change) throw new WorkError('INVALID_INPUT', '변경을 찾을 수 없습니다. 새로고침해 주세요.');
  const acknowledge = input.acknowledge === true;
  let edit: { changes: CurrentizeContent['changes']; target: CurrentizeContent['changes'][number] } | null;
  if (acknowledge) {
    // 확인함 — 글을 넣지 않으므로 빈 칸·여러 줄 칸·표 구조 확인도 닫을 수 있다
    edit = acknowledgeChange(content.changes, change);
    if (!edit) throw new WorkError('INVALID_INPUT', '확인 필요인 변경만 확인함으로 닫을 수 있습니다.');
  } else {
    const blocked = changeEditBlock(change);
    if (blocked) throw new WorkError('INVALID_INPUT', blocked);
    const after = typeof input.after === 'string' ? cleanFieldValue(input.after) : '';
    if (!after.trim()) throw new WorkError('INVALID_INPUT', '올해 글을 적어 주세요.');
    if (after.length > MAX_SLOT_TEXT) throw new WorkError('INVALID_INPUT', `한 곳에 ${MAX_SLOT_TEXT.toLocaleString()}자까지 넣을 수 있습니다.`);
    edit = applyUserEdit(content.changes, change, after);
    if (!edit) return { version: null, run: null, unchanged: true };
  }
  const target = edit.target;
  const updated: CurrentizeContent = { ...content, changes: edit.changes };
  const v = await ctx.store.saveVersion({
    taskId: task.id,
    organizationId: task.organization_id,
    baseVersion: cur.number,
    fields: [],
    content: carriedContent({ ...cur.content, currentize: updated }),
    templateVersionId: null,
    origin: 'edit',
    reason: acknowledge ? `변경 ${target.id} 확인함` : `변경 ${target.id} 직접 수정`,
    actorId: actor.userId,
    runId: null,
    sourceIds: [],
  });
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  const run = await enqueuePackage(ctx, task, v.id, actor.userId);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'document.edited', details: { version: v.version, change: target.id, ...(acknowledge ? { acknowledged: true } : {}) } });
  return { version: { id: v.id, version: v.version }, run: runDto(run), unchanged: false };
}

/**
 * 뽑은 항목 고치기(2026-12-06) — 접수공문·회의·인수인계의 항목 표(처리표·후속조치표·업무 목록)에서 칸 값·구분을 고치거나 줄을 뺀다.
 * 새 판 → 파일 만들기. 확인 사항은 고친 항목으로 다시 세고(itemsReview), 문서(HWPX) 칸 중 아직 항목에서 만든 글 그대로인 칸만
 * 새 항목으로 다시 채운다(직원·AI가 고친 칸은 그대로).
 */
export async function editItems(ctx: WorkContext, actor: WorkActor, taskId: string, input: { baseVersion: unknown; itemId?: unknown; values?: unknown; type?: unknown; remove?: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (typeof input.baseVersion !== 'number') throw new WorkError('INVALID_INPUT', 'baseVersion이 필요합니다.');
  if (task.status === 'archived') throw new WorkError('INVALID_INPUT', '보관된 작업은 바꿀 수 없습니다.', 409);
  const edit = parseItemEdit(input);
  if (!edit) throw new WorkError('INVALID_INPUT', '고칠 항목과 값을 보내 주세요.');
  const cur = await currentVersionNumber(ctx, task);
  if (!cur.id) throw new WorkError('INVALID_INPUT', '아직 만든 문서가 없습니다. 먼저 파일을 만들어 주세요.', 409);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 최신 판을 불러온 뒤 다시 저장해 주세요.', 409, { currentVersion: cur.number });
  const content = (cur.content as { items?: ItemsContent } | null)?.items;
  const wf = ITEMS_WORKFLOWS[task.workflow_key as ItemsWorkflowKey];
  if (!wf || content?.schema !== 'items/1') throw new WorkError('INVALID_INPUT', '뽑은 항목이 있는 판이 아닙니다.');
  const result = applyItemEdit({ items: content.items, extra: content.extra }, wf, edit);
  if (!result.ok) throw new WorkError('INVALID_INPUT', result.message);
  if (!result.state) return { version: null, run: null, unchanged: true };
  const form = task.form as Record<string, unknown>;
  const next: ItemsContent = {
    ...content,
    items: result.state.items,
    extra: result.state.extra,
    review: itemsReview(wf, { form, items: result.state.items, meta: content.meta, summary: content.summary, hasDepartmentMap: Boolean(content.extra) }, content.review),
  };
  // 문서 칸 — 옛 항목에서 만든 글 그대로인 칸만 새 항목의 글로(직원·AI가 고친 칸·잠근 칸은 그대로)
  let fields = cur.fields;
  if (wf.fieldValues && fields.length) {
    const byId = (values: Record<string, string>) => {
      const out: Record<string, { value: string }> = {};
      for (const f of fields) if (values[f.label] !== undefined) out[f.id] = { value: values[f.label] };
      return out;
    };
    const oldGen = byId(wf.fieldValues({ form, items: content.items, meta: content.meta, summary: content.summary }));
    const newGen = byId(wf.fieldValues({ form, items: next.items, meta: next.meta, summary: next.summary }));
    const probe = mergeGenerated(fields, oldGen, { origin: 'system', keepUserEdits: false });
    const same = fields.filter((f) => oldGen[f.id] && !f.locked && !probe.changed.includes(f.id)).map((f) => f.id);
    if (same.length) fields = mergeGenerated(fields, newGen, { origin: 'system', onlyIds: same }).fields;
  }
  const v = await ctx.store.saveVersion({
    taskId: task.id,
    organizationId: task.organization_id,
    baseVersion: cur.number,
    fields,
    content: { ...(cur.content ?? {}), items: next },
    templateVersionId: task.template_version_id,
    origin: 'edit',
    reason: result.summary.slice(0, 500),
    actorId: actor.userId,
    runId: null,
    sourceIds: [],
  });
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  const run = await enqueuePackage(ctx, task, v.id, actor.userId);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'document.edited', details: { version: v.version, item: edit.itemId, ...(edit.remove ? { removed: true } : {}) } });
  return { version: { id: v.id, version: v.version }, run: runDto(run), unchanged: false };
}

/** 복구 = 과거 내용으로 새 판(과거 판·파일은 그대로 — A09) */
export async function restoreVersion(ctx: WorkContext, actor: WorkActor, taskId: string, versionId: string, input: { baseVersion: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  const old = await ctx.store.getVersion(versionId, task.organization_id);
  if (!old || old.task_id !== task.id) throw new WorkError('NOT_FOUND', '판을 찾을 수 없습니다.', 404);
  const cur = await currentVersionNumber(ctx, task);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 새로고침해 주세요.', 409, { currentVersion: cur.number });
  const fields = normalizeStoredFields(old.fields).map((f) => ({ ...f, origin: f.origin === 'empty' ? f.origin : ('restore' as const) }));
  const v = await ctx.store.saveVersion({
    taskId: task.id,
    organizationId: task.organization_id,
    baseVersion: cur.number,
    fields,
    templateVersionId: old.template_version_id,
    origin: 'restore',
    reason: `${old.version}판 내용으로 복구`,
    actorId: actor.userId,
    runId: null,
    sourceIds: old.source_ids,
    content: old.content,
  });
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  const run = await enqueuePackage(ctx, task, v.id, actor.userId);
  return { version: { id: v.id, version: v.version }, run: runDto(run) };
}

export async function listVersions(ctx: WorkContext, actor: WorkActor, taskId: string) {
  const { task } = await loadTask(ctx, actor, taskId);
  const [versions, artifacts] = await Promise.all([ctx.store.listVersions(task.id, task.organization_id), ctx.store.listArtifacts(task.id, task.organization_id)]);
  return versions.map((v) => ({
    id: v.id,
    version: v.version,
    origin: v.origin,
    changeReason: v.change_reason,
    createdBy: v.created_by,
    createdAt: v.created_at,
    current: v.id === task.current_document_version_id,
    artifacts: artifacts.filter((a) => a.document_version_id === v.id).map(artifactDto),
  }));
}

/** AI 수정 후보 요청 — 선택한 칸만(문서 전체 변경은 칸을 모두 고른 경우뿐) */
export async function requestRevision(ctx: WorkContext, actor: WorkActor, taskId: string, input: { baseVersion: unknown; fieldIds: unknown; instruction: unknown; idempotencyKey: unknown }) {
  await requireNewTasksEnabled(ctx, actor);
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  const key = cleanKey(input.idempotencyKey);
  const cur = await currentVersionNumber(ctx, task);
  if (!cur.id) throw new WorkError('INVALID_INPUT', '아직 만든 문서가 없습니다.', 409);
  if (input.baseVersion !== cur.number) throw new WorkError('VERSION_CONFLICT', '그 사이 문서가 바뀌었습니다. 새로고침해 주세요.', 409, { currentVersion: cur.number });
  const ids = Array.isArray(input.fieldIds) ? input.fieldIds.filter((x): x is string => typeof x === 'string') : [];
  if (!ids.length || ids.length > 20 || ids.some((id) => !cur.fields.some((f) => f.id === id))) throw new WorkError('INVALID_INPUT', '수정할 칸을 1~20개 골라 주세요.');
  if (ids.every((id) => cur.fields.find((f) => f.id === id)!.locked)) throw new WorkError('INVALID_INPUT', '고른 칸이 모두 잠겨 있습니다. 잠금을 풀거나 다른 칸을 고르세요.', 422);
  const instruction = typeof input.instruction === 'string' ? input.instruction.trim().slice(0, 1000) : '';
  if (!instruction) throw new WorkError('INVALID_INPUT', '어떻게 고칠지 적어 주세요.');
  const proposal = await ctx.store.insertProposal({ organization_id: task.organization_id, task_id: task.id, base_version: cur.number, field_ids: ids, instruction, created_by: actor.userId });
  const payload = { operation: 'revise', proposalId: proposal.id };
  const { run } = await ctx.store.enqueueRun({
    taskId: task.id,
    organizationId: task.organization_id,
    operation: 'revise',
    idempotencyKey: key,
    payload,
    payloadHash: hashPayload({ operation: 'revise', baseVersion: cur.number, ids, instruction }),
    baseVersion: cur.number,
    inputVersionId: cur.id,
    requestedBy: actor.userId,
  });
  await ctx.store.updateProposal(proposal.id, task.organization_id, { run_id: run.id });
  return { proposalId: proposal.id, run: runDto(run) };
}

export async function getProposal(ctx: WorkContext, actor: WorkActor, taskId: string, proposalId: string) {
  const { task } = await loadTask(ctx, actor, taskId);
  const p = await ctx.store.getProposal(proposalId, task.organization_id);
  if (!p || p.task_id !== task.id) throw new WorkError('NOT_FOUND', '수정 요청을 찾을 수 없습니다.', 404);
  const run = p.run_id ? await ctx.store.getRun(p.run_id, task.organization_id) : null;
  return { id: p.id, status: p.status, baseVersion: p.base_version, fieldIds: p.field_ids, instruction: p.instruction, changes: p.proposal ?? [], run: run ? runDto(run) : null };
}

/** 후보 적용 — 최신 판·권한·잠금을 다시 본 뒤 새 판 → 파일 */
export async function applyProposal(ctx: WorkContext, actor: WorkActor, taskId: string, proposalId: string, input: { baseVersion: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  const p = await ctx.store.getProposal(proposalId, task.organization_id);
  if (!p || p.task_id !== task.id) throw new WorkError('NOT_FOUND', '수정 요청을 찾을 수 없습니다.', 404);
  if (p.status !== 'ready') throw new WorkError('INVALID_INPUT', p.status === 'applied' ? '이미 적용한 후보입니다.' : '아직 적용할 수 있는 후보가 없습니다.', 409);
  const cur = await currentVersionNumber(ctx, task);
  if (input.baseVersion !== cur.number || p.base_version !== cur.number) {
    await ctx.store.updateProposal(p.id, task.organization_id, { status: 'stale' }, 'ready');
    throw new WorkError('VERSION_CONFLICT', '후보를 만든 뒤 문서가 바뀌어 적용하지 않았습니다. 다시 요청해 주세요.', 409, { currentVersion: cur.number });
  }
  const changes = Object.fromEntries((p.proposal ?? []).map((c) => [c.fieldId, { value: c.after }]));
  const merged = mergeGenerated(cur.fields, changes, { origin: 'ai', onlyIds: p.field_ids });
  if (!merged.changed.length) throw new WorkError('INVALID_INPUT', '바뀔 내용이 없습니다(잠긴 칸이거나 같은 글).', 409);
  const v = await ctx.store.saveVersion({
    taskId: task.id,
    organizationId: task.organization_id,
    baseVersion: cur.number,
    fields: merged.fields,
    content: carriedContent(cur.content),
    templateVersionId: task.template_version_id,
    origin: 'revise',
    reason: `AI 수정 적용: ${p.instruction}`.slice(0, 500),
    actorId: actor.userId,
    runId: null,
    sourceIds: [],
  });
  const marked = await ctx.store.updateProposal(p.id, task.organization_id, { status: 'applied', applied_version_id: v.id }, 'ready');
  if (!marked) throw new WorkError('VERSION_CONFLICT', '다른 화면에서 이미 처리한 후보입니다.', 409);
  await ctx.store.setTaskStatus(task.id, task.organization_id, 'needs_review');
  const run = await enqueuePackage(ctx, task, v.id, actor.userId);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'document.revision_applied', details: { version: v.version, fields: merged.changed } });
  return { version: { id: v.id, version: v.version }, run: runDto(run) };
}

/** 확인 사항 처리·검토 완료. 검토 완료는 지금 판에 대해서만(오래된 승인은 409) */
export async function reviewTask(
  ctx: WorkContext,
  actor: WorkActor,
  taskId: string,
  input: { action: unknown; itemId?: unknown; note?: unknown; versionId?: unknown }
) {
  const { task, access } = await loadTask(ctx, actor, taskId, 'read');
  if (!task.current_document_version_id) throw new WorkError('INVALID_INPUT', '아직 만든 문서가 없습니다.', 409);
  if (input.action === 'resolve' || input.action === 'acknowledge') {
    if (!access.edit && !access.review) throw new WorkError('FORBIDDEN', '확인 사항을 처리할 권한이 없습니다.', 403);
    if (typeof input.itemId !== 'string') throw new WorkError('INVALID_INPUT', 'itemId가 필요합니다.');
    const items = await ctx.store.listReviewItems(task.current_document_version_id, task.organization_id);
    const item = items.find((i) => i.id === input.itemId);
    if (!item) throw new WorkError('NOT_FOUND', '확인 사항을 찾을 수 없습니다(판이 바뀌었을 수 있습니다).', 404);
    if (item.severity === 'blocking' && input.action === 'acknowledge') throw new WorkError('INVALID_INPUT', '반드시 고쳐야 하는 사항은 확인만으로 넘길 수 없습니다. 내용을 고친 뒤 다시 확인하세요.', 422);
    if (item.severity === 'blocking' && item.code === 'REQUIRED_EMPTY') {
      const cur = await currentVersionNumber(ctx, task);
      const f = cur.fields.find((x) => item.field_ids.includes(x.id));
      if (f && !f.value.trim()) throw new WorkError('INVALID_INPUT', `'${f.label}' 칸이 아직 비어 있습니다.`, 422);
    }
    const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : null;
    await ctx.store.updateReviewItem(item.id, task.organization_id, task.current_document_version_id, {
      state: input.action === 'resolve' ? 'resolved' : 'acknowledged',
      resolved_by: actor.userId,
      resolution_note: note,
      resolved_at: ctx.now().toISOString(),
    });
    return { ok: true };
  }
  if (input.action === 'approve') {
    if (!access.review) throw new WorkError('FORBIDDEN', '검토를 마칠 권한이 없습니다.', 403);
    if (input.versionId !== task.current_document_version_id) throw new WorkError('VERSION_CONFLICT', '그 사이 새 판이 생겼습니다. 최신 판을 확인한 뒤 검토를 마쳐 주세요.', 409);
    const gate = await completionGate(ctx, task);
    if (gate.blocking > 0) throw new WorkError('INVALID_INPUT', `반드시 고쳐야 할 사항 ${gate.blocking}건이 남아 있습니다.`, 422);
    if (gate.needsCheck > 0) throw new WorkError('INVALID_INPUT', `확인 필요 ${gate.needsCheck}건이 남아 있습니다. 대조에서 올해 글을 넣거나 '확인함'으로 닫아 주세요.`, 422);
    if (!gate.artifactReady) throw new WorkError('INVALID_INPUT', '이 판의 결과 파일이 아직 준비되지 않았습니다. 파일이 만들어진 뒤 검토를 마쳐 주세요.', 409);
    await ctx.store.setTaskStatus(task.id, task.organization_id, 'completed', { approved_version_id: task.current_document_version_id, approved_by: actor.userId, approved_at: ctx.now().toISOString() });
    await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'task.approved', details: { version_id: task.current_document_version_id } });
    return { ok: true, status: 'completed' };
  }
  throw new WorkError('INVALID_INPUT', '알 수 없는 검토 동작입니다.');
}

/**
 * 완료 조건(서버 판정) — 필요한 파일이 지금 판으로 있고 검증됐으며, 막는 사항이 없다.
 * 현행화 판은 변경 목록에 확인 필요가 하나라도 남으면 막는다(needsCheck) — 확인 사항 화면에는 종류마다 20개만 실리므로 목록 전체를 센다
 */
export async function completionGate(ctx: WorkContext, task: WorkTaskRow) {
  const versionId = task.current_document_version_id!;
  const [items, artifacts, version] = await Promise.all([
    ctx.store.listReviewItems(versionId, task.organization_id),
    ctx.store.listArtifacts(task.id, task.organization_id),
    ctx.store.getVersion(versionId, task.organization_id),
  ]);
  const blocking = items.filter((i) => i.severity === 'blocking' && i.state === 'open').length;
  const currentize = (version?.content as { currentize?: CurrentizeContent } | null)?.currentize;
  const needsCheck = currentize?.schema === 'currentize/1' ? currentize.changes.filter((c) => c.status === 'needs_check').length : 0;
  // 함께 만드는 파일이 여럿이면 모두 지금 판으로 있어야 한다(회의록 + 후속조치표 등). 선택 산출물(1쪽 요약)은 요구하지 않고,
  // 현행화 판은 파일 만들기와 같은 목록(주 결과 + 변경 내역표)
  const keys = requiredKeysFor(task, version?.content ?? null);
  const artifactReady = keys.length > 0 && missingOutputKeys(task, versionId, version?.content ?? null, artifacts).length === 0;
  return { blocking, artifactReady, needsCheck };
}

export async function cancelRun(ctx: WorkContext, actor: WorkActor, taskId: string, runId: string) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  const run = await ctx.store.getRun(runId, task.organization_id);
  if (!run || run.task_id !== task.id) throw new WorkError('NOT_FOUND', '실행을 찾을 수 없습니다.', 404);
  const updated = await ctx.store.requestCancel(run.id, task.organization_id);
  if (updated?.status === 'canceled' && task.current_run_id === run.id && task.status === 'processing') {
    await ctx.store.setTaskStatus(task.id, task.organization_id, task.current_document_version_id ? 'needs_review' : 'ready');
  }
  // 취소 '요청 접수'와 '실제 취소 완료'를 구분해 돌려준다
  return { run: runDto(updated ?? run), canceled: updated?.status === 'canceled', requested: Boolean(updated) };
}

/**
 * 함께 작업하는 사람(2026-12-05) — 구성원 역할·권한 판정(access.ts)은 처음부터 있었지만 사람을 더하는 길이 없어,
 * 주무관이 만든 초안을 팀장이 열어 검토할 수 없었다. 주인만 더하고 빼며(보관된 작업은 못 바꿈), 같은 기관의 쓸 수 있는 직원만.
 * 보기는 작업을 읽을 수 있는 사람 모두(누가 이 작업을 보는지 알 수 있게).
 */
export const MAX_TASK_MEMBERS = 20;
const MEMBER_ROLES: readonly MemberRole[] = ['viewer', 'editor', 'reviewer'];

async function memberViews(ctx: WorkContext, task: WorkTaskRow) {
  const members = await ctx.store.getMembers(task.id);
  const labels = new Map((await ctx.store.getUserLabels([task.owner_id, ...members.map((m) => m.user_id)], task.organization_id)).map((u) => [u.id, u]));
  const view = (id: string, role: 'owner' | MemberRole) => ({ userId: id, name: labels.get(id)?.full_name ?? null, email: labels.get(id)?.email ?? null, role });
  return [view(task.owner_id, 'owner'), ...members.map((m) => view(m.user_id, m.role))];
}

export async function listTaskMembers(ctx: WorkContext, actor: WorkActor, taskId: string) {
  const { task, access } = await loadTask(ctx, actor, taskId);
  return { members: await memberViews(ctx, task), canManage: access.manageMembers };
}

export async function setTaskMember(ctx: WorkContext, actor: WorkActor, taskId: string, input: { email: unknown; role: unknown }) {
  const { task, access } = await loadTask(ctx, actor, taskId);
  if (!access.manageMembers) throw new WorkError('FORBIDDEN', '함께 작업할 사람은 작업을 만든 사람만 정할 수 있습니다.', 403);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new WorkError('INVALID_INPUT', '이메일을 바르게 적어 주세요.');
  if (!MEMBER_ROLES.includes(input.role as MemberRole)) throw new WorkError('INVALID_INPUT', '역할을 골라 주세요(보기만·함께 고치기·검토).');
  const role = input.role as MemberRole;
  const user = await ctx.store.findOrgUserByEmail(email, task.organization_id);
  if (!user) throw new WorkError('INVALID_INPUT', '이 기관에서 쓰고 있는 직원의 이메일이 아닙니다.');
  if (user.id === task.owner_id) throw new WorkError('INVALID_INPUT', '작업을 만든 사람은 이미 모든 권한이 있습니다.');
  const members = await ctx.store.getMembers(task.id);
  const existing = members.find((m) => m.user_id === user.id);
  if (!existing && members.length >= MAX_TASK_MEMBERS) throw new WorkError('INVALID_INPUT', `함께 작업할 사람은 ${MAX_TASK_MEMBERS}명까지입니다.`, 409);
  if (existing?.role !== role) {
    await ctx.store.addMember(task.id, task.organization_id, user.id, role, actor.userId);
    await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: existing ? 'member.role_changed' : 'member.added', details: { user_id: user.id, role, before: existing?.role ?? null } });
  }
  return { members: await memberViews(ctx, task), canManage: true };
}

export async function removeTaskMember(ctx: WorkContext, actor: WorkActor, taskId: string, userId: string) {
  const { task, access } = await loadTask(ctx, actor, taskId);
  if (!access.manageMembers) throw new WorkError('FORBIDDEN', '함께 작업할 사람은 작업을 만든 사람만 정할 수 있습니다.', 403);
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !(await ctx.store.removeMember(task.id, task.organization_id, userId))) {
    throw new WorkError('NOT_FOUND', '이 작업에 함께하는 사람이 아닙니다.', 404);
  }
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'member.removed', details: { user_id: userId } });
  return { members: await memberViews(ctx, task), canManage: true };
}

/**
 * 작업 넘기기(2026-12-05) — 인사이동·퇴직 때 진행 중인 업무 작업의 주인을 같은 기관 동료에게 넘긴다.
 * 주인만(보관된 작업은 못 넘김), 받는 사람은 함께 작업하기와 같은 '쓸 수 있는 직원'. 작업의 부서도 받는 사람 부서로 — 업무 현황이 지금 담당 부서로 센다.
 * 넘긴 사람은 '보기만'으로 남는다(받는 사람이 뺄 수 있음). 받는 사람이 구성원이었으면 그 줄은 뺀다.
 * 순서: 넘긴 사람을 구성원으로 먼저 넣고 → 주인을 조건부로 바꾸고(지금 주인일 때만) → 받는 사람의 구성원 줄을 뺀다.
 * 주인 바꾸기가 실패하면 넣은 구성원 줄을 거둬, 어느 단계에서 멈춰도 넘긴 사람이 작업을 잃지 않는다.
 */
export async function transferTask(ctx: WorkContext, actor: WorkActor, taskId: string, input: { email: unknown }) {
  const { task, access } = await loadTask(ctx, actor, taskId);
  if (!access.isOwner) throw new WorkError('FORBIDDEN', '작업을 만든 사람만 넘길 수 있습니다.', 403);
  if (!access.manageMembers) throw new WorkError('INVALID_INPUT', '보관된 작업은 넘길 수 없습니다.', 409);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new WorkError('INVALID_INPUT', '이메일을 바르게 적어 주세요.');
  const to = await ctx.store.findOrgUserByEmail(email, task.organization_id);
  if (!to || !to.department_id) throw new WorkError('INVALID_INPUT', '이 기관에서 쓰고 있는 직원의 이메일이 아닙니다.');
  if (to.id === task.owner_id) throw new WorkError('INVALID_INPUT', '이미 이 작업을 만든 사람입니다.');
  const before = (await ctx.store.getMembers(task.id)).find((m) => m.user_id === actor.userId);
  if (!before) await ctx.store.addMember(task.id, task.organization_id, actor.userId, 'viewer', to.id);
  const moved = await ctx.store.transferOwner(task.id, task.organization_id, actor.userId, to.id, to.department_id);
  if (!moved) {
    if (!before) await ctx.store.removeMember(task.id, task.organization_id, actor.userId);
    throw new WorkError('VERSION_CONFLICT', '그 사이 작업이 바뀌었습니다. 새로 고쳐 다시 시도해 주세요.', 409);
  }
  await ctx.store.removeMember(task.id, task.organization_id, to.id);
  await ctx.store.insertEvent({
    organizationId: task.organization_id,
    taskId: task.id,
    actorId: actor.userId,
    type: 'task.owner_changed',
    details: { from: actor.userId, to: to.id, from_department: task.department_id, to_department: to.department_id },
  });
  return { transferred: true };
}

/**
 * 작업 지우기(2026-12-05) — 만든 사람만, 처리 중이 아닐 때만. 되돌릴 수 없다.
 * 순서는 사용자 탈퇴와 같다: 저장소 경로를 먼저 모으고 → 작업 행을 지우고(판·원자료·결과물·실행·확인 사항·사건이 연쇄 삭제) → 저장소 원본을 지운다.
 * 행을 지우기 전에 원본을 지우면, 행 삭제가 실패했을 때 기록만 남고 파일이 사라진다.
 * 사건은 작업에 묶으면 함께 지워지므로 기관 단위 사건(task_id NULL)으로 남긴다 — 제목·파일 이름은 싣지 않는다.
 */
/**
 * 작업 보관·풀기(2026-12-06) — 다 끝난 작업을 내 작업함 '전체'에서 치운다. 지우기와 달리 판·파일·원자료가 그대로 남고 읽기·내려받기는 된다.
 * 만든 사람만, 처리 중이거나 기다리는 실행이 있으면 409. 풀면 지금 판·승인 상태에서 상태를 다시 정한다
 * (승인한 판이 지금 판이면 완료, 판이 있으면 검토 필요, 아직 판이 없으면 입력 필요/만들 준비됨).
 */
export async function archiveTask(ctx: WorkContext, actor: WorkActor, taskId: string, input: { archived: unknown }) {
  if (typeof input.archived !== 'boolean') throw new WorkError('INVALID_INPUT', 'archived는 참·거짓이어야 합니다.');
  const { task, access } = await loadTask(ctx, actor, taskId);
  if (!access.isOwner) throw new WorkError('FORBIDDEN', '작업을 만든 사람만 보관하거나 풀 수 있습니다.', 403);
  if (input.archived === (task.status === 'archived')) return { status: task.status, unchanged: true };
  if (input.archived) {
    if (task.status === 'processing' || (await ctx.store.getActiveRun(task.id, task.organization_id))) {
      throw new WorkError('VERSION_CONFLICT', 'AI가 처리하는 중에는 보관할 수 없습니다. 끝난 뒤 보관해 주세요.', 409);
    }
  }
  const next: WorkTaskRow['status'] = input.archived
    ? 'archived'
    : task.current_document_version_id
      ? task.approved_version_id && task.approved_version_id === task.current_document_version_id ? 'completed' : 'needs_review'
      : 'draft';
  const updated = await ctx.store.updateTaskIfRevision(task.id, task.organization_id, task.revision, { status: next, archived_at: input.archived ? ctx.now().toISOString() : null });
  if (!updated) throw new WorkError('VERSION_CONFLICT', '그 사이 작업이 바뀌었습니다. 새로고침한 뒤 다시 해 주세요.', 409);
  if (next === 'draft') await refreshReadiness(ctx, updated);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: input.archived ? 'task.archived' : 'task.unarchived', details: {} });
  const after = await ctx.store.getTask(task.id, task.organization_id);
  return { status: after?.status ?? next, unchanged: false };
}

export async function deleteTask(ctx: WorkContext, actor: WorkActor, taskId: string) {
  const { task, access } = await loadTask(ctx, actor, taskId);
  if (!access.isOwner) throw new WorkError('FORBIDDEN', '작업을 만든 사람만 지울 수 있습니다.', 403);
  const busy = 'AI가 처리하는 중에는 지울 수 없습니다. 실행을 멈추거나 끝난 뒤 지워 주세요.';
  if (task.status === 'processing') throw new WorkError('VERSION_CONFLICT', busy, 409);
  const [sources, artifacts] = await Promise.all([
    ctx.store.listSources(task.id, task.organization_id),
    ctx.store.listArtifacts(task.id, task.organization_id),
  ]);
  const paths = [
    ...sources.flatMap((s) => [s.storage_path, s.extract_path]),
    ...artifacts.flatMap((a) => [a.storage_path, typeof a.preview?.pdfPath === 'string' ? a.preview.pdfPath : null]),
  ].filter((p): p is string => typeof p === 'string' && p.length > 0);
  if (!(await ctx.store.deleteTaskIfIdle(task.id, task.organization_id))) throw new WorkError('VERSION_CONFLICT', busy, 409);
  let filesRemoved = true;
  if (paths.length > 0) {
    try {
      await ctx.files.remove([...new Set(paths)]);
    } catch {
      filesRemoved = false;
    }
  }
  await ctx.store.insertEvent({
    organizationId: task.organization_id,
    taskId: null,
    actorId: actor.userId,
    type: 'task.deleted',
    details: { task_id: task.id, workflow: task.workflow_key, sources: sources.length, artifacts: artifacts.length, files_removed: filesRemoved },
  });
  return { deleted: true, filesRemoved };
}

/**
 * 원자료 지우기(2026-12-06) — 잘못 올린 파일(다른 부서 자료·같은 파일 두 번·개인정보가 든 파일)을 지울 길이 없어,
 * 그 파일이 다음 초안 만들기마다 근거·취합에 들어갔고 작업을 통째로 지우는 것 말고는 빼낼 수 없었다.
 * 고칠 수 있는 사람만, 처리 중인 실행이 없을 때만(실행이 고정한 원자료가 사라지지 않게). 이미 만든 판·결과 파일은 그대로이고
 * 다음 '초안 다시 만들기'부터 빠진다. 행(근거 행 연쇄) → 저장소 원본·읽은 내용 순 — 저장소 삭제 실패는 사건에 남긴다.
 */
export async function deleteSource(ctx: WorkContext, actor: WorkActor, taskId: string, sourceId: string) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (task.status === 'archived') throw new WorkError('INVALID_INPUT', '보관된 작업은 바꿀 수 없습니다.', 409);
  if (!/^[0-9a-f-]{36}$/i.test(sourceId)) throw new WorkError('NOT_FOUND', '원자료를 찾을 수 없습니다.', 404);
  const source = await ctx.store.getSource(sourceId, task.organization_id);
  if (!source || source.task_id !== task.id) throw new WorkError('NOT_FOUND', '원자료를 찾을 수 없습니다.', 404);
  if (!(await ctx.store.deleteSourceIfIdle(source.id, task.id, task.organization_id))) {
    throw new WorkError('VERSION_CONFLICT', 'AI가 처리하는 중에는 원자료를 지울 수 없습니다. 끝난 뒤 지워 주세요.', 409);
  }
  const paths = [source.storage_path, source.extract_path].filter((p): p is string => typeof p === 'string' && p.length > 0);
  let filesRemoved = true;
  try {
    if (paths.length) await ctx.files.remove(paths);
  } catch {
    filesRemoved = false;
  }
  const fresh = await ctx.store.getTask(task.id, task.organization_id);
  if (fresh) await refreshReadiness(ctx, fresh);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'source.deleted', details: { source_id: source.id, purpose: source.purpose, files_removed: filesRemoved } });
  return { deleted: true, filesRemoved };
}

export async function getRunForActor(ctx: WorkContext, actor: WorkActor, taskId: string, runId: string) {
  const { task } = await loadTask(ctx, actor, taskId);
  const run = await ctx.store.getRun(runId, task.organization_id);
  if (!run || run.task_id !== task.id) throw new WorkError('NOT_FOUND', '실행을 찾을 수 없습니다.', 404);
  return runDto(run);
}

/** 내려받기 — 지금 권한을 다시 보고 짧은 수명의 서명 주소. 주소는 기록에 남기지 않는다 */
export async function artifactDownloadUrl(ctx: WorkContext, actor: WorkActor, artifactId: string): Promise<string> {
  if (!/^[0-9a-f-]{36}$/i.test(artifactId)) throw new WorkError('NOT_FOUND', '파일을 찾을 수 없습니다.', 404);
  const a = await ctx.store.getArtifact(artifactId, actor.organizationId);
  if (!a) throw new WorkError('NOT_FOUND', '파일을 찾을 수 없습니다.', 404);
  const { task } = await loadTask(ctx, actor, a.task_id, 'download').catch(() => {
    throw new WorkError('NOT_FOUND', '파일을 찾을 수 없습니다.', 404);
  });
  if (a.validation_status !== 'valid') throw new WorkError('OUTPUT_INVALID', '검사를 통과하지 못한 파일은 내려받을 수 없습니다.', 409);
  const url = await ctx.files.signedDownloadUrl(a.storage_path, a.file_name, DOWNLOAD_URL_TTL_SECONDS);
  if (!url) throw new WorkError('STORAGE_FAILED', '내려받을 주소를 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'artifact.downloaded', details: { artifact_id: a.id } });
  return url;
}

/** 결과물 모음 — 내가 볼 수 있는 작업의 파일만 */
/** 다른 작업의 결과 파일을 이 작업의 원자료로 — 이 작업은 고칠 수 있어야 하고, 원래 작업은 내려받을 수 있어야 한다(같은 기관) */
export async function importArtifactAsSource(ctx: WorkContext, actor: WorkActor, taskId: string, input: { artifactId: unknown; purpose?: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (typeof input.artifactId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.artifactId)) throw new WorkError('INVALID_INPUT', 'artifactId가 필요합니다.');
  const art = await ctx.store.getArtifact(input.artifactId, actor.organizationId);
  if (!art) throw new WorkError('NOT_FOUND', '결과 파일을 찾을 수 없습니다.', 404);
  if (art.task_id === task.id) throw new WorkError('INVALID_INPUT', '같은 작업의 결과 파일은 원자료로 가져올 수 없습니다.');
  // 원래 작업을 볼 수 없으면 404 — 남의 작업 파일이 있는지도 알려 주지 않는다
  await loadTask(ctx, actor, art.task_id, 'download');
  if (art.validation_status !== 'valid') throw new WorkError('INVALID_INPUT', '검사를 통과한 결과 파일만 가져올 수 있습니다.', 409);
  const purpose = (['reference', 'data', 'request', 'template', 'evidence'] as const).find((p) => p === input.purpose) ?? 'reference';
  const src = await copyArtifactToSource(ctx, task, actor.userId, art, purpose);
  if (src.status === 'ready') await refreshReadiness(ctx, task);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'source.imported', details: { source_id: src.id, from_task_id: art.task_id, artifact_id: art.id } });
  return sourceDto(src);
}

/** 대화에서 만든 파일·대화 첨부 중 본인 것 — 업무 원자료로 가져올 목록(이름·크기·때만) */
export async function listLegacyFiles(ctx: WorkContext, actor: WorkActor) {
  return ctx.store.listLegacyFiles(actor.userId, actor.organizationId);
}

/**
 * 대화에서 만든 파일(generated_files)·대화 첨부(chat_attachments)를 이 작업의 원자료로 — 본인 것·같은 기관만(06 문서 M4).
 * 바이트를 복사한다: 원래 대화를 지워도(연쇄 삭제·첨부 정리) 이 작업의 원자료는 남는다. 원본 참조는 origin에만
 */
export async function importLegacyFile(ctx: WorkContext, actor: WorkActor, taskId: string, input: { kind: unknown; id: unknown; purpose?: unknown }) {
  const { task } = await loadTask(ctx, actor, taskId, 'edit');
  if (input.kind !== 'generated' && input.kind !== 'attachment') throw new WorkError('INVALID_INPUT', 'kind는 generated 또는 attachment여야 합니다.');
  if (typeof input.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.id)) throw new WorkError('INVALID_INPUT', 'id가 필요합니다.');
  const row = await ctx.store.getLegacyFile(input.kind, input.id, actor.userId, actor.organizationId);
  // 남의 것·다른 기관 것이면 있는지도 알리지 않는다
  if (!row) throw new WorkError('NOT_FOUND', '파일을 찾을 수 없습니다.', 404);
  const bytes = await ctx.files.get(row.storage_path);
  if (!bytes) throw new WorkError('NOT_FOUND', '원래 파일이 지워져 가져오지 못했습니다.', 404);
  const purpose = (['reference', 'data', 'request', 'template', 'evidence'] as const).find((p) => p === input.purpose) ?? 'reference';
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const src = await copyBytesToSource(ctx, task, actor.userId, { fileName: row.file_name, bytes, mimeType: row.mime_type ?? 'application/octet-stream', purpose, origin: { type: input.kind === 'generated' ? 'chat_generated_file' : 'chat_attachment', id: input.id, sha256 } });
  if (src.status === 'ready') await refreshReadiness(ctx, task);
  await ctx.store.insertEvent({ organizationId: task.organization_id, taskId: task.id, actorId: actor.userId, type: 'source.imported_legacy', details: { source_id: src.id, kind: input.kind } });
  return sourceDto(src);
}

export async function listMyFiles(ctx: WorkContext, actor: WorkActor) {
  const { items } = await listTasks(ctx, actor, { limit: 50 });
  const out: (ReturnType<typeof artifactDto> & { taskTitle: string; current: boolean })[] = [];
  for (const t of items) {
    const arts = await ctx.store.listArtifacts(t.id, actor.organizationId);
    for (const a of arts) out.push({ ...artifactDto(a), taskTitle: t.title, current: a.document_version_id === t.currentDocumentVersionId });
  }
  return out.sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
}
