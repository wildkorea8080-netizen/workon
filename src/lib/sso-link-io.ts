// src/lib/sso-link-io.ts
// 그룹웨어 링크 로그인·자동 등록(0141)의 DB·기록 — sso-link.ts의 LinkIo 기본 구현. 기관 SSO(org-sso.ts)의 것을 되도록 그대로 쓴다.
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logSystem } from '@/lib/logger';
import { logSecurityEvent } from '@/lib/security-log';
import { recordSignIn, signInRecordDeps } from '@/lib/sign-in-record';
import { checkUserSeats } from '@/lib/user-seats';
import { defaultSsoIo } from '@/lib/org-sso';
import type { LinkConfigRow, LinkIo, LinkUserRow } from '@/lib/sso-link';

const USER_COLUMNS = 'id, email, full_name, role, department_id, is_active, deleted_at, is_super_admin, sso_consent_version';

/** ilike에서 `%`·`_`·`\`는 글자 그대로 */
const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

class LinkIoError extends Error {
  constructor(step: string) { super(`sso_link_${step}`); this.name = `LinkIoError(${step})`; }
}

async function orgOfDepartment(departmentId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from('departments').select('organization_id').eq('id', departmentId).maybeSingle();
  if (error) throw new LinkIoError('dept_read');
  return (data as { organization_id: string | null } | null)?.organization_id ?? null;
}

// 운영 기록은 기관·단계마다 10분에 한 번(틀린 링크를 거듭 눌러도 기록이 쌓이지 않게)
const reported = new Map<string, number>();

export function defaultLinkIo(meta: { ip: string | null; userAgent: string | null } = { ip: null, userAgent: null }): LinkIo {
  const sso = defaultSsoIo(meta);
  return {
    now: () => Date.now(),
    loadOrgBySlug: sso.loadOrgBySlug,
    decrypt: sso.decrypt,
    lockIfDormant: sso.lockIfDormant,
    syncDepartment: (a) => sso.syncDepartment!(a),
    syncRole: (a) => sso.syncRole!(a),
    async loadLink(organizationId) {
      const { data, error } = await supabaseAdmin.from('org_sso_links')
        .select('organization_id, enabled, key_encrypted, email_domains, dept_mappings').eq('organization_id', organizationId).maybeSingle();
      if (error) throw new LinkIoError('link_read');
      return (data as LinkConfigRow | null) ?? null;
    },
    async oidcDomains(organizationId) {
      const row = await sso.loadConfig(organizationId);
      return row?.email_domains ?? null;
    },
    async provisionDepartment(organizationId) {
      const { data, error } = await supabaseAdmin.from('organizations').select('sso_provision_department_id').eq('id', organizationId).maybeSingle();
      if (error) throw new LinkIoError('provision_read');
      const id = (data as { sso_provision_department_id: string | null } | null)?.sso_provision_department_id ?? null;
      // 대기 부서가 그 사이 다른 기관 것이 되었으면(있을 수 없지만) 꺼진 것으로 본다
      if (id && (await orgOfDepartment(id)) !== organizationId) return null;
      return id;
    },
    async departmentInOrg(departmentId, organizationId) {
      return (await orgOfDepartment(departmentId)) === organizationId;
    },
    async findBySubject(organizationId, issuer, sub) {
      const { data, error } = await supabaseAdmin.from('org_sso_subjects').select('user_id')
        .eq('organization_id', organizationId).eq('issuer', issuer).eq('subject', sub).maybeSingle();
      if (error) throw new LinkIoError('subject_read');
      const userId = (data as { user_id: string } | null)?.user_id;
      if (!userId) return null;
      const { data: user, error: userError } = await supabaseAdmin.from('users').select(USER_COLUMNS).eq('id', userId).maybeSingle();
      if (userError) throw new LinkIoError('user_read');
      return (user as LinkUserRow | null) ?? null;
    },
    async subjectOfUser(organizationId, issuer, userId) {
      const { data, error } = await supabaseAdmin.from('org_sso_subjects').select('subject')
        .eq('organization_id', organizationId).eq('issuer', issuer).eq('user_id', userId).limit(1);
      if (error) throw new LinkIoError('subject_read');
      return ((data ?? []) as { subject: string }[])[0]?.subject ?? null;
    },
    async findUser(email, organizationId) {
      const { data, error } = await supabaseAdmin.from('users').select(USER_COLUMNS).ilike('email', likeExact(email)).limit(2);
      if (error) throw new LinkIoError('user_read');
      const rows = (data ?? []) as LinkUserRow[];
      if (rows.length !== 1) return null;
      const user = rows[0];
      if (!user.department_id) return null;
      return (await orgOfDepartment(user.department_id)) === organizationId ? user : null;
    },
    async emailElsewhere(email, organizationId) {
      const { data, error } = await supabaseAdmin.from('users').select('id, department_id').ilike('email', likeExact(email)).is('deleted_at', null).limit(5);
      if (error) throw new LinkIoError('email_read');
      for (const row of (data ?? []) as { id: string; department_id: string | null }[]) {
        if (!row.department_id) return true; // 소속 없는 계정이 이 이메일을 쥐고 있다 — 만들 수 없다
        if ((await orgOfDepartment(row.department_id)) !== organizationId) return true;
      }
      return false;
    },
    async claimJti(keyHash, organizationId, expiresAt) {
      // 지난 줄을 치우고 넣는다 — 같은 열쇠가 있으면(이미 씀) 23505
      const { error: pruneError } = await supabaseAdmin.from('sso_link_uses').delete().lt('expires_at', new Date().toISOString());
      if (pruneError) throw new LinkIoError('jti_prune');
      const { error } = await supabaseAdmin.from('sso_link_uses').insert({ key_hash: keyHash, organization_id: organizationId, expires_at: expiresAt });
      if (error?.code === '23505') return false;
      if (error) throw new LinkIoError('jti_write');
      return true;
    },
    checkSeats: (departmentId) => checkUserSeats(departmentId, 1),
    async createUser({ email, name, departmentId, consentVersion, jobTitle, phone }) {
      const now = new Date().toISOString();
      const { data, error } = await supabaseAdmin.from('users')
        .insert({ email, full_name: name, role: 'USER', department_id: departmentId, sso_provisioned_at: now, sso_consent_at: now, sso_consent_version: consentVersion, job_title: jobTitle ?? null, phone: phone ?? null })
        .select('id').single();
      if (error?.code === '23505') return 'taken';
      if (error || !data) throw new LinkIoError('user_create');
      return { id: (data as { id: string }).id };
    },
    async bindSubject({ organizationId, issuer, subject, userId }) {
      await sso.rememberSubject!({ organizationId, issuer, subject, userId });
    },
    async unbindSubject({ organizationId, issuer, subject }) {
      const { error } = await supabaseAdmin.from('org_sso_subjects').delete().eq('organization_id', organizationId).eq('issuer', issuer).eq('subject', subject);
      if (error) throw new LinkIoError('subject_delete');
    },
    async fillProfile({ userId, jobTitle, phone }) {
      // 비어 있는 칸만 — 직원이 '내 정보'에 적은 값은 덮지 않는다
      for (const [column, value] of [['job_title', jobTitle], ['phone', phone]] as const) {
        if (!value) continue;
        const { error } = await supabaseAdmin.from('users').update({ [column]: value }).eq('id', userId).is(column, null);
        if (error) throw new LinkIoError('profile_write');
      }
    },
    async setConsent(userId, version) {
      const { error } = await supabaseAdmin.from('users').update({ sso_consent_at: new Date().toISOString(), sso_consent_version: version }).eq('id', userId);
      if (error) throw new LinkIoError('consent_write');
    },
    async record(outcome, email, user) {
      await recordSignIn(signInRecordDeps(), { outcome, email, ip: meta.ip, userAgent: `SSO 링크 · ${meta.userAgent ?? ''}`.slice(0, 300), user });
    },
    async logProvisioned({ userId, departmentId, organizationId, source, mapped }) {
      await logSecurityEvent(departmentId, userId, 'user_provisioned_by_sso', {
        target_user_id: userId, department_id: departmentId, organization_id: organizationId, via: source === 'link' ? 'groupware_link' : 'oidc', department_from: mapped ? 'mapping' : 'waiting',
      }, 'medium');
    },
    async report(step, detail, organizationId) {
      const key = `${organizationId ?? '-'}:${step}:${detail}`;
      const last = reported.get(key);
      if (last && Date.now() - last < 10 * 60_000) return;
      reported.set(key, Date.now());
      await logSystem({ level: 'warning', category: 'auth', message: `그룹웨어 링크·자동 등록 실패(${step})`, details: { detail }, ...(organizationId ? { orgId: organizationId } : {}) }).catch(() => {});
    },
    mintSession: (user) => sso.mintSession(user),
  };
}
