/**
 * 초대할 이메일이 이미 가입된 계정인지(2026-12-10).
 *
 * 한 계정은 한 기관에만 속한다(`users.department_id` 하나). 그런데 슈퍼관리자의 새 기관 등록과 '새 초대 링크 생성'은
 * 이메일이 이미 다른 기관에 가입돼 있어도 기관·초대를 만들어, 초대받은 사람이 가입할 때에야 '이미 가입된 이메일'로 막혔고
 * 초대 화면은 이메일을 고칠 수 없게 고정해 막다른 길이었다. 이제 만들기 **전에** 본다 — 가입돼 있으면 409와 어느 기관인지,
 * 못 읽으면 503(닫힘 — 만들지 않음).
 *
 * 탈퇴 처리한 계정은 이메일이 `withdrawn+…@deleted.invalid`로 바뀌므로 걸리지 않는다. users 행 없이 Auth 계정만 있는 이메일도
 * 가입(`auth.admin.createUser`)에서 막히므로 함께 본다.
 */
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { findAuthUserByEmail } from '@/lib/super-admin-create';

export type InviteEmailCheck =
  | { ok: true }
  | { ok: false; status: 409 | 503; message: string };

export interface InviteEmailDeps {
  /** 지우지 않은 users 행 — 없으면 null, 못 읽으면 던진다. orgName은 소속 기관 이름(모르면 null). */
  findUser(email: string): Promise<{ orgName: string | null } | null>;
  /** Auth 계정 id — 없으면 null, 못 읽으면 undefined. */
  findAuth(email: string): Promise<string | null | undefined>;
}

export const INVITE_EMAIL_UNKNOWN_MESSAGE = '이메일이 이미 가입돼 있는지 지금 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';

export function inviteEmailTakenMessage(orgName: string | null): string {
  const where = orgName ? `'${orgName}' 기관에` : '다른 기관에';
  return `이미 ${where} 가입된 이메일입니다. 한 계정은 한 기관에만 속할 수 있으니 다른 이메일로 초대해 주세요.`;
}

/** ilike에서 `%`·`_`·`\`를 글자 그대로 — 이메일의 `_`가 아무 글자로 맞지 않게 */
function likeExact(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export function inviteEmailDeps(): InviteEmailDeps {
  return {
    async findUser(email) {
      const { data, error } = await supabaseAdmin
        .from('users')
        .select('id, department_id')
        .ilike('email', likeExact(email))
        .is('deleted_at', null)
        .limit(1);
      if (error) throw error;
      const row = (data ?? [])[0] as { id: string; department_id: string | null } | undefined;
      if (!row) return null;
      if (!row.department_id) return { orgName: null };
      const { data: dept, error: deptErr } = await supabaseAdmin
        .from('departments').select('organization_id').eq('id', row.department_id).maybeSingle();
      if (deptErr || !dept?.organization_id) return { orgName: null };
      const { data: org, error: orgErr } = await supabaseAdmin
        .from('organizations').select('name').eq('id', dept.organization_id).maybeSingle();
      if (orgErr) return { orgName: null };
      return { orgName: typeof org?.name === 'string' ? org.name : null };
    },
    findAuth: (email) => findAuthUserByEmail(email),
  };
}

export async function checkInviteEmail(email: string, deps: InviteEmailDeps = inviteEmailDeps()): Promise<InviteEmailCheck> {
  const want = email.trim().toLowerCase();
  try {
    const user = await deps.findUser(want);
    if (user) return { ok: false, status: 409, message: inviteEmailTakenMessage(user.orgName) };
  } catch {
    return { ok: false, status: 503, message: INVITE_EMAIL_UNKNOWN_MESSAGE };
  }
  const auth = await deps.findAuth(want);
  if (auth === undefined) return { ok: false, status: 503, message: INVITE_EMAIL_UNKNOWN_MESSAGE };
  if (auth) return { ok: false, status: 409, message: inviteEmailTakenMessage(null) };
  return { ok: true };
}
