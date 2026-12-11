import { NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { actorScopeOr503 } from '@/lib/actor-scope-response';
import { logSecurityEvent } from '@/lib/security-log';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { encryptApiKey, EncryptionKeyMissingError } from '@/lib/crypto';
import { newLinkKey } from '@/lib/sso-link-spec';

export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

/**
 * 그룹웨어 링크 키 만들기(0141) — 기관 전체 관리자만, 대리 접근 중 403. 응답에서 한 번만 보인다(저장은 AES 암호화).
 * 다시 만들면 옛 키는 곧바로 무효다(그룹웨어 쪽 키도 바꿔야 한다). 보안 로그 high(키는 싣지 않음)
 */
export async function POST() {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !isAdminSession(session)) return jsonError('관리자 권한이 필요합니다.', 403);
  if (session.user.isImpersonating) return jsonError('대리 접근 중에는 키를 만들 수 없습니다.', 403);
  const scope = await actorScopeOr503(session);
  if (scope instanceof Response) return scope;
  if (!scope?.managesWholeOrganization || !scope.organizationId) return jsonError('기관 전체 관리자(최상위 부서 소속)만 키를 만들 수 있습니다.', 403);
  try {
    const key = newLinkKey();
    const now = new Date().toISOString();
    const { data: existing, error: readError } = await supabaseAdmin.from('org_sso_links').select('organization_id').eq('organization_id', scope.organizationId).maybeSingle();
    if (readError) throw new Error('read');
    const row = { key_encrypted: encryptApiKey(key), key_created_at: now, updated_by: scope.userId, updated_at: now };
    const { error } = existing
      ? await supabaseAdmin.from('org_sso_links').update(row).eq('organization_id', scope.organizationId)
      : await supabaseAdmin.from('org_sso_links').insert({ organization_id: scope.organizationId, enabled: false, ...row });
    if (error) throw new Error('write');
    await logSecurityEvent(scope.departmentId, scope.userId, 'org_sso_link_key_created', { organization_id: scope.organizationId, replaced: !!existing }, 'high');
    return NextResponse.json({ ok: true, data: { key, keyCreatedAt: now } });
  } catch (error) {
    if (error instanceof EncryptionKeyMissingError) return jsonError('서버의 암호화 키가 없어 링크 키를 저장하지 못했습니다. 서비스 운영자에게 문의하세요.', 503);
    return jsonError('링크 키를 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
}
