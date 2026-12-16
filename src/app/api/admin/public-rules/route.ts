import { NextResponse, type NextRequest } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { logSecurityEvent } from '@/lib/security-log';
import { enableAgentCapability, recordAgentEvent } from '@/lib/agent-store';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { checkUploadTargets, organizationUploadBlock } from '@/lib/document-upload';
import { PublicRulesError, fetchRuleList } from '@/lib/public-rules/law-client';
import { importRules, parseSeqs, withStates } from '@/lib/public-rules/import';
import { loadImportedDocs, publicRuleImportDeps } from '@/lib/public-rules/deps';
import { MAX_RULES_PER_IMPORT, cleanOrgName, isPublicRuleKind } from '@/lib/public-rules/spec';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function jsonError(message: string, status: number, code?: string) {
  return NextResponse.json({ ok: false, error: { message, ...(code ? { code } : {}) } }, { status });
}
const WHOLE_ONLY = '공개 규정 가져오기는 기관 전체 관리자(최상위 부서 소속)만 합니다.';

function lawError(error: unknown) {
  if (error instanceof PublicRulesError) {
    return jsonError(error.message, error.code === 'rejected' ? 502 : 503, `law_${error.code}`);
  }
  return jsonError('공개 규정을 지금 불러오지 못했습니다. 잠시 뒤 다시 해 주세요.', 503);
}

/** 넣을 수 있는 비서 — 이 기관의 공식·부서 대화형 비서(지운 것·링크형·입력형 앱 빼고) */
async function importableAgents(organizationId: string) {
  const { data, error } = await supabaseAdmin
    .from('agents')
    .select('id, name, tier, agent_type, app_definition')
    .eq('organization_id', organizationId)
    .in('tier', ['official', 'department'])
    .is('deleted_at', null)
    .order('display_order')
    .order('name');
  if (error) throw new Error(`agents(public-rules): ${error.message}`);
  return (data ?? [])
    .filter((a: { agent_type: string | null; app_definition: unknown }) => a.agent_type !== 'link' && !a.app_definition)
    .map((a: { id: string; name: string; tier: string }) => ({ id: a.id, name: a.name, tier: a.tier }));
}

/**
 * 공개 규정 가져오기(2026-12-16, 설계 docs/superpowers/specs/2026-12-16-public-regulation-import-design.md) — 기관 전체 관리자만.
 * GET ?kind=pi|public&org=기관명 → 법제처의 그 기관 현행 규정 목록(이미 넣음·개정됨·새것). org가 없으면 기관 이름·비서만.
 * POST { kind, org, seqs[≤20], agentId } → 고른 규정을 비서 문서함에(대리 접근 403, 보안 로그 low)
 */
export async function GET(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError(WHOLE_ONLY, 403);

  const params = new URL(request.url).searchParams;
  const kindRaw = params.get('kind') ?? 'pi';
  if (!isPublicRuleKind(kindRaw)) return jsonError('kind는 pi(공공기관)나 public(지방공사·공단)이어야 합니다.', 400);
  const orgRaw = params.get('org');

  let orgName: string;
  let agents;
  try {
    const [{ data: org, error: orgError }, agentList] = await Promise.all([
      supabaseAdmin.from('organizations').select('name').eq('id', actor.organizationId).maybeSingle(),
      importableAgents(actor.organizationId),
    ]);
    if (orgError) throw new Error(orgError.message);
    orgName = (org as { name?: string } | null)?.name ?? '';
    agents = agentList;
  } catch {
    return jsonError('기관 정보를 지금 읽지 못했습니다. 잠시 뒤 다시 해 주세요.', 503);
  }

  if (orgRaw === null) {
    return NextResponse.json({ ok: true, data: { orgName, agents, kind: kindRaw, rules: null, truncated: false, canManage: !session.user.isImpersonating } });
  }
  const query = cleanOrgName(orgRaw);
  if (!query) return jsonError('기관 이름을 1~60자로 적어 주세요.', 400);

  let listed;
  try {
    listed = await fetchRuleList(kindRaw, query);
  } catch (error) {
    return lawError(error);
  }
  let imported;
  try {
    imported = await loadImportedDocs(actor.organizationId);
  } catch {
    return jsonError('이미 넣은 문서를 지금 읽지 못했습니다. 잠시 뒤 다시 해 주세요.', 503);
  }
  return NextResponse.json({
    ok: true,
    data: { orgName, agents, kind: kindRaw, query, rules: withStates(listed.rules, imported), truncated: listed.truncated, canManage: !session.user.isImpersonating },
  });
}

export async function POST(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 공개 규정을 넣을 수 없습니다.', 403);
  const actor = await actorScopeOr503(session);
  if (actor instanceof Response) return actor;
  if (!actor?.organizationId || !actor.departmentId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  if (!actor.managesWholeOrganization) return jsonError(WHOLE_ONLY, 403);

  const body = await readJsonObject(request);
  if (!body) return jsonError(BAD_BODY_MESSAGE, 400);
  if (!isPublicRuleKind(body.kind)) return jsonError('kind는 pi(공공기관)나 public(지방공사·공단)이어야 합니다.', 400);
  const orgName = cleanOrgName(body.org);
  if (!orgName) return jsonError('기관 이름을 1~60자로 적어 주세요.', 400);
  const seqs = parseSeqs(body.seqs);
  if (!seqs) return jsonError(`넣을 규정을 1~${MAX_RULES_PER_IMPORT}개 골라 주세요.`, 400);
  if (typeof body.agentId !== 'string' || !body.agentId) return jsonError('넣을 비서를 골라 주세요.', 400);

  const block = await organizationUploadBlock(actor.organizationId);
  if (block) return jsonError(block, 403);

  const targets = await checkUploadTargets([body.agentId], actor);
  if (!targets.ok) return jsonError(targets.message, targets.status);
  const target = targets.targets.get(body.agentId)!;
  if (target.tier !== 'official' && target.tier !== 'department') return jsonError('공식·부서 비서에만 넣을 수 있습니다.', 400);

  // 목록을 한 번 더 받아 고른 번호가 정말 이 기관의 현행 규정인지 보고, 본문에 없는 시행일을 얻는다
  let listEffective: Record<string, string | null>;
  try {
    const listed = await fetchRuleList(body.kind, orgName);
    listEffective = Object.fromEntries(listed.rules.map((r) => [r.seq, r.effective]));
  } catch (error) {
    return lawError(error);
  }
  const unknown = seqs.filter((s) => !(s in listEffective));
  if (unknown.length) return jsonError('목록에 없는 규정이 섞여 있습니다 — 목록을 다시 찾아 골라 주세요.', 409);

  let results;
  try {
    results = await importRules(publicRuleImportDeps(), {
      listEffective,
      organizationId: actor.organizationId,
      kind: body.kind,
      orgName,
      seqs,
      agentId: body.agentId,
      target,
      actor: { userId: actor.userId, departmentId: actor.departmentId },
    });
  } catch {
    return jsonError('공개 규정을 지금 넣지 못했습니다. 잠시 뒤 다시 해 주세요.', 503);
  }

  const importedCount = results.filter((r) => r.status === 'imported').length;
  if (importedCount > 0) {
    // 비서 타임라인·문서 찾기 켜기(판에 남음) — 화면 올리기와 같다. 실패해도 넣기는 됐다
    await recordAgentEvent(body.agentId, 'document_added', actor.userId, {
      file_name: `공개 규정 ${importedCount}건(법제처)`, via: 'public_rules',
    }).catch(() => {});
    await enableAgentCapability(body.agentId, 'doc_search', actor.userId).catch(() => {});
    await logSecurityEvent(actor.departmentId, actor.userId, 'public_rules_imported', {
      kind: body.kind, agent_id: body.agentId, rules: importedCount,
      files: results.reduce((n, r) => n + r.files, 0), replaced: results.filter((r) => r.replaced).length,
    }, 'low');
  }
  return NextResponse.json({ ok: true, data: { results } });
}
