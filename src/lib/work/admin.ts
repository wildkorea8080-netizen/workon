// src/lib/work/admin.ts
import { createHash, randomUUID } from 'crypto';
import type { WorkContext } from './context';
import { WorkError, type WorkActor } from './types';
import type { TemplateVersionRow } from './store/types';
import { readFillableTemplate, generateDocumentFile } from './documents/generate-file';
import { fieldsFromSlots } from './documents/fields';
import { applySlotLabels, planSlotLabels, slotLabelOverrides } from './template-labels';
import { DOCUMENT_SUPPORT, templateLabel } from './documents/templates';
import { WORKFLOWS, CATALOG_VERSION } from './catalog';
import { getWorkflowImpl } from './workflows';
import type { WorkflowKey } from './types';

/**
 * 기관 관리자 — 기관 양식 등록·시험 생성·확인 기록·사용 중지, 업무 비서 켜고 끄기, 업무 현황(숫자만).
 *
 *  - 관리자도 직원 작업의 원문·파일은 열지 않는다(현황은 건수·실패 코드만 — 03 문서 '관리자 확장')
 *  - 시험 생성은 자리마다 시험 글을 넣어 만든 파일의 **패키지 검사**다. 한글 검증이라 적지 않는다
 *  - '한글에서 확인함'은 관리자가 직접 연 기록(누가·언제·메모)일 뿐 자동 검증이 아니다 — 그렇게 표시한다
 */
export const MAX_TEMPLATE_BYTES = 4 * 1024 * 1024;

export function requireWorkAdmin(actor: WorkActor) {
  if (!actor.isAdmin) throw new WorkError('FORBIDDEN', '기관 관리자만 할 수 있습니다.', 403);
}

export const WORK_WHOLE_ORG_ONLY =
  '기관 업무 설정(업무 켜고 끄기·기관 양식)은 기관 전체를 관리하는 관리자(최상위 부서 소속)만 바꿀 수 있습니다.';

/**
 * 기관 업무 설정을 **바꾸는** 일은 기관 전체 관리자만(2026-11-18). 업무 켜고 끄기와 기관 양식은 기관의 모든 직원에게 걸리는데,
 * 예전에는 하위 부서 관리자도 기관 전체의 업무를 끄고 기관 양식을 등록·중지할 수 있었다(기관 정보·비서 카테고리·태그 분류표와 같은 규칙).
 * 보기(목록·현황)는 관리자 누구나 — 현황은 관리 범위로 센다.
 */
export function requireWholeOrgWorkAdmin(actor: WorkActor) {
  requireWorkAdmin(actor);
  if (actor.managesWholeOrganization !== true) throw new WorkError('FORBIDDEN', WORK_WHOLE_ORG_ONLY, 403);
}

function templatePath(orgId: string, id: string, ext: string) {
  return `work/${orgId}/templates/${id}.${ext}`;
}

/** 양식 칸 이름이 업무가 꼭 쓰는 칸을 갖췄는지 — 갖추지 않으면 그 업무에서 고를 때 빈 칸이 남는다 */
export function workflowFit(tv: Pick<TemplateVersionRow, 'manifest'>): { key: string; name: string; missing: string[] }[] {
  const labels = new Set(applySlotLabels((tv.manifest as { slots?: { id: string; label: string }[] }).slots ?? [], tv.manifest).map((s) => s.label));
  return WORKFLOWS.filter((w) => w.inputs.some((i) => i.type === 'template'))
    .map((w) => ({ w, impl: getWorkflowImpl(w.key) }))
    .filter((x) => x.impl && x.impl.kind !== 'collection' && x.impl.kind !== 'settlement')
    .map(({ w, impl }) => ({ key: w.key, name: w.name, missing: impl!.requiredFieldLabels.filter((l) => !labels.has(l)) }));
}

export function adminTemplateDto(tv: TemplateVersionRow) {
  const raw = (tv.manifest as { slots?: { id: string; label: string; kind: string; hint?: string | null }[] }).slots ?? [];
  const o = slotLabelOverrides(tv.manifest);
  // 자리마다 지금 이름·자동으로 찾은 이름·힌트(2026-12-06 — 칸 이름 고치기)
  const slots = raw.map((s) => ({ id: s.id, label: o[s.id] ?? s.label, autoLabel: s.label, kind: s.kind, hint: s.hint ?? null }));
  return {
    id: tv.id,
    name: tv.name,
    fileName: tv.file_name,
    format: tv.format,
    source: tv.source,
    status: tv.status,
    label: templateLabel(tv),
    slots,
    verification: tv.verification,
    createdAt: tv.created_at,
    fit: workflowFit(tv),
  };
}

/**
 * 기관 양식 등록 — HWPX(표시·자동 자리)·DOCX(표시)만. 채울 자리를 못 찾는 양식은 받지 않는다(대체 경로로 다른 서식을 만들지 않게).
 * 같은 파일(sha256)을 다시 올리면 있던 판을 돌려준다. 올린 뒤 바로 시험 생성까지 한다
 */
export async function registerOrgTemplate(
  ctx: WorkContext,
  actor: WorkActor,
  input: { name: unknown; fileName: string; bytes: Buffer; agentTemplateId?: string | null }
) {
  requireWholeOrgWorkAdmin(actor);
  const name = typeof input.name === 'string' ? input.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  if (!name) throw new WorkError('INVALID_INPUT', '양식 이름을 적어 주세요.');
  const ext = /\.(hwpx|docx)$/i.exec(input.fileName)?.[1]?.toLowerCase();
  if (!ext) throw new WorkError('INVALID_INPUT', '기관 양식은 HWPX·DOCX만 등록할 수 있습니다(HWP는 한글에서 HWPX로 저장해 올려 주세요).');
  if (input.bytes.length > MAX_TEMPLATE_BYTES) throw new WorkError('INVALID_INPUT', '양식 파일은 4MB까지 올릴 수 있습니다.', 413);
  const read = await readFillableTemplate(input.bytes, input.fileName); // 자리를 못 찾으면 TEMPLATE_UNSUPPORTED(이유 포함)
  const sha256 = createHash('sha256').update(input.bytes).digest('hex');
  const existing = (await ctx.store.listOrgTemplatesAdmin(actor.organizationId)).find((t) => t.sha256 === sha256 && t.status !== 'retired');
  if (existing) return adminTemplateDto(existing);
  const id = randomUUID();
  const path = templatePath(actor.organizationId, id, ext);
  try {
    await ctx.files.put(path, input.bytes, ext === 'hwpx' ? 'application/hwp+zip' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  } catch {
    throw new WorkError('STORAGE_FAILED', '양식 파일을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
  let tv: TemplateVersionRow;
  try {
    tv = await ctx.store.insertTemplateVersion({
      organization_id: actor.organizationId,
      source: input.agentTemplateId ? 'agent_template' : 'upload',
      builtin_ref: null,
      agent_template_id: input.agentTemplateId ?? null,
      storage_path: path,
      name,
      file_name: input.fileName.slice(0, 200),
      format: read.format,
      sha256,
      version: 1,
      status: 'draft',
      manifest: { slots: read.slots.map((s) => ({ id: s.id, label: s.label, kind: s.kind, hint: s.hint })) },
      supported: { ...DOCUMENT_SUPPORT },
      verification: null,
      created_by: actor.userId,
    } as Omit<TemplateVersionRow, 'id' | 'created_at'>);
  } catch (e) {
    await ctx.files.remove([path]).catch(() => undefined);
    throw e;
  }
  await ctx.store.insertEvent({ organizationId: actor.organizationId, taskId: null, actorId: actor.userId, type: 'template.registered', details: { template_id: tv.id, format: tv.format, slots: read.slots.length } });
  return testOrgTemplate(ctx, actor, tv.id);
}

/** 기관 양식의 칸 이름 고치기(2026-12-06) — 기관 전체 관리자만, 사용 중지한 양식은 안 됨. 다음에 만드는 초안부터 쓴다(이미 만든 판·파일은 그대로) */
export async function setTemplateLabels(ctx: WorkContext, actor: WorkActor, id: string, labels: unknown) {
  requireWholeOrgWorkAdmin(actor);
  const tv = await ctx.store.getTemplateVersion(id, actor.organizationId);
  if (!tv || tv.organization_id !== actor.organizationId) throw new WorkError('NOT_FOUND', '양식을 찾을 수 없습니다.', 404);
  if (tv.status === 'retired') throw new WorkError('INVALID_INPUT', '사용 중지한 양식은 고칠 수 없습니다.', 409);
  const slots = tv.manifest.slots ?? [];
  const plan = planSlotLabels(slots, slotLabelOverrides(tv.manifest), labels);
  if (!plan.ok) throw new WorkError('INVALID_INPUT', plan.message);
  if (plan.changed === 0) return adminTemplateDto(tv);
  const updated = await ctx.store.updateTemplateVersion(tv.id, actor.organizationId, { manifest: { ...tv.manifest, labels: plan.labels } });
  if (!updated) throw new WorkError('NOT_FOUND', '양식을 찾을 수 없습니다.', 404);
  await ctx.store.insertEvent({ organizationId: actor.organizationId, taskId: null, actorId: actor.userId, type: 'template.labels_changed', details: { template_id: tv.id, changed: plan.changed, overrides: Object.keys(plan.labels).length } });
  return adminTemplateDto(updated);
}

/** 시험 생성 — 자리마다 시험 글을 넣어 실제 엔진으로 만들고 패키지 검사. 통과하면 '자동 검사 통과(한글 확인 전)'로 쓸 수 있다 */
export async function testOrgTemplate(ctx: WorkContext, actor: WorkActor, id: string) {
  requireWholeOrgWorkAdmin(actor);
  const tv = await ctx.store.getTemplateVersion(id, actor.organizationId);
  if (!tv || tv.organization_id !== actor.organizationId) throw new WorkError('NOT_FOUND', '양식을 찾을 수 없습니다.', 404);
  if (tv.status === 'retired') throw new WorkError('INVALID_INPUT', '사용 중지한 양식입니다.', 409);
  const bytes = tv.storage_path ? await ctx.files.get(tv.storage_path) : null;
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== tv.sha256) throw new WorkError('TEMPLATE_MISSING', '양식 파일을 불러오지 못했거나 등록한 파일과 다릅니다.', 409);
  const read = await readFillableTemplate(bytes, tv.file_name);
  const fields = fieldsFromSlots(read.slots).map((f) => ({ ...f, value: f.type === 'paragraph' ? `시험 글 — ${f.label}\n둘째 줄` : `시험 ${f.label}` }));
  const doc = await generateDocumentFile(bytes, tv.file_name, fields);
  if (!doc.check.valid) {
    await ctx.store.updateTemplateVersion(tv.id, actor.organizationId, { verification: { kind: 'package-test', result: 'failed', at: ctx.now().toISOString(), problems: doc.check.problems.slice(0, 5) } });
    throw new WorkError('OUTPUT_INVALID', `시험 생성 파일이 검사를 통과하지 못했습니다: ${doc.check.problems.slice(0, 3).join('; ')}`, 422);
  }
  const keepAttest = (tv.verification as { kind?: string } | null)?.kind === 'admin-attested' && tv.status === 'verified';
  const updated = await ctx.store.updateTemplateVersion(tv.id, actor.organizationId, keepAttest ? {} : {
    status: 'mapped',
    verification: { kind: 'package-test', result: 'passed', at: ctx.now().toISOString(), slots: read.slots.length, entries: doc.check.entries, by: actor.userId },
  });
  return adminTemplateDto(updated ?? tv);
}

/** 관리자가 한글에서 열어 본 기록 — 시험 생성을 통과한 양식만. 자동 검증이 아님을 기록에 남긴다 */
export async function attestOrgTemplate(ctx: WorkContext, actor: WorkActor, id: string, note: unknown) {
  requireWholeOrgWorkAdmin(actor);
  const tv = await ctx.store.getTemplateVersion(id, actor.organizationId);
  if (!tv || tv.organization_id !== actor.organizationId) throw new WorkError('NOT_FOUND', '양식을 찾을 수 없습니다.', 404);
  if (tv.status !== 'mapped') throw new WorkError('INVALID_INPUT', '시험 생성을 통과한 양식만 확인 기록을 남길 수 있습니다.', 409);
  const text = typeof note === 'string' ? note.trim().slice(0, 300) : '';
  if (text.length < 5) throw new WorkError('INVALID_INPUT', '무엇을 확인했는지 5자 이상 적어 주세요(예: 한글 2022에서 열어 쪽 배치 확인).');
  const prev = tv.verification ?? {};
  const updated = await ctx.store.updateTemplateVersion(tv.id, actor.organizationId, {
    status: 'verified',
    verification: { kind: 'admin-attested', by: actor.userId, at: ctx.now().toISOString(), note: text, packageTest: prev, automated: false },
  });
  await ctx.store.insertEvent({ organizationId: actor.organizationId, taskId: null, actorId: actor.userId, type: 'template.attested', details: { template_id: tv.id } });
  return adminTemplateDto(updated!);
}

/** 사용 중지 — 새 작업에서 고를 수 없게. 이미 이 판을 쓰는 작업은 그대로(판의 파일은 지우지 않음) */
export async function retireOrgTemplate(ctx: WorkContext, actor: WorkActor, id: string) {
  requireWholeOrgWorkAdmin(actor);
  const tv = await ctx.store.getTemplateVersion(id, actor.organizationId);
  if (!tv || tv.organization_id !== actor.organizationId) throw new WorkError('NOT_FOUND', '양식을 찾을 수 없습니다.', 404);
  const updated = await ctx.store.updateTemplateVersion(tv.id, actor.organizationId, { status: 'retired' });
  await ctx.store.insertEvent({ organizationId: actor.organizationId, taskId: null, actorId: actor.userId, type: 'template.retired', details: { template_id: tv.id } });
  return adminTemplateDto(updated!);
}

/** 대화 비서에 올려 둔 기관 양식(agent_templates)을 업무 양식으로 — 같은 기관의 것만, 바이트를 복사 */
export async function importAgentTemplate(ctx: WorkContext, actor: WorkActor, agentTemplateId: unknown) {
  requireWholeOrgWorkAdmin(actor);
  const list = await ctx.store.listOrgAgentTemplates(actor.organizationId);
  const t = list.find((x) => x.id === agentTemplateId);
  if (!t) throw new WorkError('NOT_FOUND', '기관 양식을 찾을 수 없습니다.', 404);
  const bytes = await ctx.files.get(t.storage_path);
  if (!bytes) throw new WorkError('STORAGE_FAILED', '원래 양식 파일을 찾지 못했습니다.', 409);
  return registerOrgTemplate(ctx, actor, { name: t.name, fileName: t.file_name, bytes, agentTemplateId: t.id });
}

export async function listAdminTemplates(ctx: WorkContext, actor: WorkActor) {
  requireWorkAdmin(actor);
  // 대화 비서에 올려 둔 양식 목록(다른 부서 비서의 이름이 실린다)은 가져올 수 있는 사람(기관 전체 관리자)에게만 준다
  const canManage = actor.managesWholeOrganization === true;
  const [mine, chat] = await Promise.all([
    ctx.store.listOrgTemplatesAdmin(actor.organizationId),
    canManage ? ctx.store.listOrgAgentTemplates(actor.organizationId) : Promise.resolve([]),
  ]);
  const imported = new Set(mine.map((t) => t.agent_template_id).filter(Boolean));
  return {
    templates: mine.map(adminTemplateDto),
    chatTemplates: chat.map((c) => ({ id: c.id, name: c.name, fileName: c.file_name, agentName: c.agent_name, imported: imported.has(c.id) })),
    /** 화면이 바꾸기 단추를 보일지 — 서버가 다시 본다 */
    canManage,
  };
}

// ── 업무 비서 켜고 끄기(기관 단위) ─────────────────────────────

export async function listInstallations(ctx: WorkContext, actor: WorkActor) {
  requireWorkAdmin(actor);
  const rows = await ctx.store.listInstallations(actor.organizationId);
  return WORKFLOWS.map((w) => {
    const r = rows.find((x) => x.workflow_key === w.key);
    const implemented = Boolean(getWorkflowImpl(w.key));
    return { key: w.key, name: w.name, implemented, status: !implemented ? 'preparing' : (r?.status ?? 'available'), updatedAt: r?.updated_at ?? null };
  });
}

export async function setInstallation(ctx: WorkContext, actor: WorkActor, key: unknown, enabled: unknown) {
  requireWholeOrgWorkAdmin(actor);
  const w = WORKFLOWS.find((x) => x.key === key);
  if (!w) throw new WorkError('INVALID_INPUT', '알 수 없는 업무입니다.');
  if (!getWorkflowImpl(w.key)) throw new WorkError('WORKFLOW_NOT_READY', '아직 준비 중인 업무입니다.', 409);
  await ctx.store.upsertInstallation(actor.organizationId, w.key, { status: enabled === true ? 'available' : 'disabled', workflowVersion: CATALOG_VERSION, installedBy: actor.userId });
  await ctx.store.insertEvent({ organizationId: actor.organizationId, taskId: null, actorId: actor.userId, type: enabled === true ? 'workflow.enabled' : 'workflow.disabled', details: { workflow_key: w.key } });
  return listInstallations(ctx, actor);
}

/** 이 기관에서 끈 업무 key — 새 작업을 막고 목록에서 '기관에서 쓰지 않음'으로 */
export async function disabledWorkflows(ctx: WorkContext, organizationId: string): Promise<Set<WorkflowKey>> {
  const rows = await ctx.store.listInstallations(organizationId);
  return new Set(rows.filter((r) => r.status === 'disabled').map((r) => r.workflow_key as WorkflowKey));
}

/**
 * 업무 현황 — 업무별 작업 수·완료·검토 대기·최근 30일 실패 실행과 가장 많은 실패 코드(원문·파일 없음).
 * **관리 범위로 센다**(2026-11-18): 기관 전체 관리자는 기관 전체, 그 밖의 관리자는 자기 부서 + 하위 부서의 작업만 —
 * 예전에는 하위 부서 관리자에게도 기관 전체의 수가 보였다(관리자 대시보드·이용통계와 같은 범위로).
 */
export async function workOverview(ctx: WorkContext, actor: WorkActor) {
  requireWorkAdmin(actor);
  const since = new Date(ctx.now().getTime() - 30 * 86_400_000).toISOString();
  const departmentIds = actor.managesWholeOrganization === true ? null : actor.managedDepartmentIds;
  const rows = await ctx.store.workStats(actor.organizationId, since, departmentIds);
  const names = new Map(WORKFLOWS.map((w) => [w.key, w.name]));
  return rows.map((r) => ({ ...r, name: names.get(r.workflow_key as WorkflowKey) ?? r.workflow_key }));
}

/**
 * 최근 실패한 업무 실행(2026-12-06) — 업무 현황은 업무마다 실패 수와 가장 많은 코드만 보여, 모델 키·저장소 장애처럼 여러 직원에게 한꺼번에
 * 생긴 실패를 관리자가 알아보기 어려웠다. 관리 범위의 최근 30일 실패를 100건까지 — 업무·단계·끝난 때·안전한 오류 문구·부서·요청자 이름만이고
 * **작업 제목·원자료·결과 글은 싣지 않는다**(관리자도 남의 작업 원문을 보지 않는다). 다시 시도는 그 직원이 작업실에서 한다
 */
export const MAX_FAILED_RUNS = 100;
const OPERATION_LABEL: Record<string, string> = { generate: '초안 만들기', package: '파일 만들기', revise: 'AI 수정 후보' };

export async function listFailedRuns(ctx: WorkContext, actor: WorkActor) {
  requireWorkAdmin(actor);
  const since = new Date(ctx.now().getTime() - 30 * 86_400_000).toISOString();
  const departmentIds = actor.managesWholeOrganization === true ? null : actor.managedDepartmentIds;
  const names = new Map(WORKFLOWS.map((w) => [w.key, w.name]));
  const rows = await ctx.store.listFailedRuns(actor.organizationId, since, departmentIds, MAX_FAILED_RUNS);
  return rows.map((r) => ({
    id: r.id,
    finishedAt: r.finished_at,
    workflow: names.get(r.workflow_key as WorkflowKey) ?? r.workflow_key,
    operation: OPERATION_LABEL[r.operation] ?? r.operation,
    code: r.error_code,
    message: r.error_message,
    department: r.department_name,
    requester: r.requester_name,
  }));
}

/**
 * 떠난 직원의 업무 작업(2026-12-05) — 작업을 만든 직원이 사용 중지·탈퇴하면 그 작업은 주인 없이 남아, 아무도 지우거나 넘기거나
 * 함께 작업할 사람을 정할 수 없었다(직원 본인의 '작업 넘기기'는 떠나기 전에만 된다). 기관 전체 관리자가 목록을 보고 같은 기관 동료에게 넘긴다.
 *  - 관리자는 내용을 열지 않는다 — 목록은 제목·업무·상태·바뀐 때·만든 사람 이름뿐이고, 넘기기는 받을 사람만 정한다
 *  - 주인이 아직 쓰는 직원이면 넘기지 않는다(409 — 그 직원이 직접 넘긴다), 사유 5자 이상, 사건 task.owner_reassigned
 */
export const MAX_ORPHAN_TASKS = 200;

export async function listOrphanTasks(ctx: WorkContext, actor: WorkActor) {
  requireWholeOrgWorkAdmin(actor);
  const names = new Map(WORKFLOWS.map((w) => [w.key, w.name]));
  const rows = await ctx.store.listOrphanTasks(actor.organizationId, MAX_ORPHAN_TASKS);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    workflow: names.get(r.workflow_key as WorkflowKey) ?? r.workflow_key,
    status: r.status,
    updatedAt: r.updated_at,
    ownerName: r.owner_name,
    ownerWithdrawn: r.owner_withdrawn,
  }));
}

export async function reassignOrphanTask(ctx: WorkContext, actor: WorkActor, taskId: string, input: { email: unknown; reason: unknown }) {
  requireWholeOrgWorkAdmin(actor);
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);
  const task = await ctx.store.getTask(taskId, actor.organizationId);
  if (!task) throw new WorkError('NOT_FOUND', '작업을 찾을 수 없습니다.', 404);
  if (await ctx.store.isUserActive(task.owner_id)) {
    throw new WorkError('VERSION_CONFLICT', '작업을 만든 직원이 아직 쓰고 있습니다 — 그 직원이 작업실의 \'작업 넘기기\'로 넘깁니다.', 409);
  }
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < 5 || reason.length > 300) throw new WorkError('INVALID_INPUT', '넘기는 까닭을 5~300자로 적어 주세요.');
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new WorkError('INVALID_INPUT', '이메일을 바르게 적어 주세요.');
  const to = await ctx.store.findOrgUserByEmail(email, actor.organizationId);
  if (!to || !to.department_id) throw new WorkError('INVALID_INPUT', '이 기관에서 쓰고 있는 직원의 이메일이 아닙니다.');
  const moved = await ctx.store.transferOwner(task.id, actor.organizationId, task.owner_id, to.id, to.department_id);
  if (!moved) throw new WorkError('VERSION_CONFLICT', '그 사이 작업이 바뀌었습니다. 새로 고쳐 다시 시도해 주세요.', 409);
  await ctx.store.removeMember(task.id, actor.organizationId, to.id);
  await ctx.store.insertEvent({
    organizationId: actor.organizationId,
    taskId: task.id,
    actorId: actor.userId,
    type: 'task.owner_reassigned',
    details: { from: task.owner_id, to: to.id, from_department: task.department_id, to_department: to.department_id, reason },
  });
  return { reassigned: true, from: task.owner_id, to: to.id };
}
