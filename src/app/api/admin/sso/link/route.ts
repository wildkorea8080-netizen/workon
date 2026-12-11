import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { readJsonObject, BAD_BODY_MESSAGE } from '@/lib/request-body';
import { logSecurityEvent } from '@/lib/security-log';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { pagedRows } from '@/lib/paged-select';
import { appBaseUrl, readGroupMappings } from '@/lib/org-sso';
import { parseLinkSettings } from '@/lib/sso-link-spec';

export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

type LinkRow = { enabled: boolean; key_encrypted: string | null; key_created_at: string | null; email_domains: string[] | null; dept_mappings: unknown };

async function readState(organizationId: string) {
  const [link, org, depts] = await Promise.all([
    supabaseAdmin.from('org_sso_links').select('enabled, key_encrypted, key_created_at, email_domains, dept_mappings').eq('organization_id', organizationId).maybeSingle(),
    supabaseAdmin.from('organizations').select('slug, sso_provision_department_id').eq('id', organizationId).maybeSingle(),
    pagedRows<{ id: string; name: string }>((a, b, w) =>
      supabaseAdmin.from('departments').select('id, name', w ? { count: 'exact' } : undefined).eq('organization_id', organizationId).order('name').order('id').range(a, b)),
  ]);
  if (link.error || org.error || depts.error || depts.truncated) throw new Error('read');
  const row = link.data as LinkRow | null;
  const o = org.data as { slug: string | null; sso_provision_department_id: string | null } | null;
  return {
    link: {
      enabled: row?.enabled === true,
      hasKey: !!row?.key_encrypted,
      keyCreatedAt: row?.key_created_at ?? null,
      emailDomains: row?.email_domains ?? [],
      deptMappings: readGroupMappings(row?.dept_mappings),
    },
    provisionDepartmentId: o?.sso_provision_department_id ?? null,
    slug: o?.slug ?? null,
    linkUrl: o?.slug ? `${appBaseUrl()}/api/sso/${encodeURIComponent(o.slug)}/link?t=` : null,
    departments: depts.data,
  };
}

/** 그룹웨어 링크 로그인·처음 온 직원 자동 등록 설정 보기(0141) — 관리자 누구나. 키는 '있음'과 만든 때만 */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  const scope = await actorScopeOr503(session);
  if (scope instanceof Response) return scope;
  if (!scope?.organizationId) return jsonError('소속 기관을 확인할 수 없습니다.', 403);
  try {
    const state = await readState(scope.organizationId);
    return NextResponse.json({ ok: true, data: { ...state, canManage: scope.managesWholeOrganization && !session.user.isImpersonating } });
  } catch {
    return jsonError('그룹웨어 링크 설정을 지금 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}

/**
 * 설정 저장 — 기관 전체 관리자만, 대리 접근 중 403. 켜려면 키와 로그인 경로(slug)가 있어야 한다.
 * 짝 표·대기 부서는 이 기관 부서만. 보안 로그 high(값의 개수·켜짐만 — 도메인·부서 이름은 싣지 않음)
 */
export async function PUT(request: NextRequest) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 바꿀 수 없습니다.', 403);
  const scope = await actorScopeOr503(session);
  if (scope instanceof Response) return scope;
  if (!scope?.managesWholeOrganization || !scope.organizationId) return jsonError('기관 전체 관리자(최상위 부서 소속)만 바꿀 수 있습니다.', 403);
  const body = await readJsonObject(request);
  if (!body) return jsonError(BAD_BODY_MESSAGE, 400);
  const parsed = parseLinkSettings(body);
  if (!parsed.ok) return jsonError(parsed.message, 400);
  const v = parsed.value;
  const orgId = scope.organizationId;
  try {
    const before = await readState(orgId);
    const ids = [...new Set([...v.deptMappings.map((m) => m.departmentId), ...(v.provisionDepartmentId ? [v.provisionDepartmentId] : [])])];
    const inOrg = new Set(before.departments.map((d: { id: string }) => d.id.toLowerCase()));
    if (ids.some((id) => !inOrg.has(id))) return jsonError('이 기관의 부서가 아닌 것이 있습니다. 부서를 다시 골라 주세요.', 400);
    if (v.enabled && !before.link.hasKey) return jsonError('먼저 링크 키를 만들어 주세요.', 400);
    if (v.enabled && !before.slug) return jsonError('기관 로그인 경로(slug)가 없어 켤 수 없습니다. 기관 정보에서 로그인 경로를 먼저 정해 주세요.', 400);

    const { error: linkError } = await supabaseAdmin.from('org_sso_links').upsert({
      organization_id: orgId, enabled: v.enabled, email_domains: v.emailDomains, dept_mappings: v.deptMappings, updated_by: scope.userId, updated_at: new Date().toISOString(),
    }, { onConflict: 'organization_id' });
    if (linkError) throw new Error('link_write');
    if ((before.provisionDepartmentId ?? null) !== v.provisionDepartmentId) {
      const { error: orgError } = await supabaseAdmin.from('organizations').update({ sso_provision_department_id: v.provisionDepartmentId }).eq('id', orgId);
      if (orgError) throw new Error('org_write');
      await logSecurityEvent(scope.departmentId, scope.userId, 'sso_provision_changed', {
        organization_id: orgId, enabled: v.provisionDepartmentId !== null, from_department_id: before.provisionDepartmentId, to_department_id: v.provisionDepartmentId,
      }, 'high');
    }
    const linkChanged = before.link.enabled !== v.enabled
      || JSON.stringify(before.link.emailDomains) !== JSON.stringify(v.emailDomains)
      || JSON.stringify(before.link.deptMappings) !== JSON.stringify(v.deptMappings);
    if (linkChanged) {
      await logSecurityEvent(scope.departmentId, scope.userId, 'org_sso_link_changed', {
        organization_id: orgId, enabled: v.enabled, email_domains: v.emailDomains.length, dept_mappings: v.deptMappings.length,
      }, 'high');
    }
    const state = await readState(orgId);
    return NextResponse.json({ ok: true, data: { ...state, canManage: true } });
  } catch {
    return jsonError('그룹웨어 링크 설정을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
