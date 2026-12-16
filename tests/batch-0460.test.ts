// 기관 ↔ 부서 내장 관계는 외래 키 이름을 적는다(2026-12-16 — 운영에서 찾음).
//
// 0141(그룹웨어 링크 자동 등록)이 `organizations.sso_provision_department_id → departments`를 더해 두 표 사이 관계가 둘이 됐다.
// 그 뒤 `departments`에서 `organizations(…)`를, `organizations`에서 `departments(…)`를 이름 없이 내장한 조회는 PostgREST가
// PGRST201('more than one relationship')로 모두 거절했다 — 2026-12-11 배포부터 슈퍼관리자 기관 상세가 열리지 않았고,
// 인원 상한 확인(`user-seats` — 직원 등록·초대 가입이 503)·초대 가입의 기관 상태(`signup-org`)·공개 링크 스위치(`share-switch`)·
// 장기 미접속 잠금·관리자 초대 메일의 기관명이 실패했다. 시험 DB는 Postgres만이라 PostgREST의 이 거절을 볼 수 없어 소스로 막는다.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const FKEY = '!departments_organization_id_fkey';
/** organizations를 이름 없이 내장해도 되는 표(organizations와 관계가 하나뿐) */
const ORG_EMBED_OK = new Set(['contracts', 'system_logs', 'access_logs', 'impersonation_logs', 'app_webhooks']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

function nearestFrom(src: string, at: number): string | null {
  const before = src.slice(Math.max(0, at - 600), at);
  const all = [...before.matchAll(/\.from\(\s*['"`]([a-z_]+)['"`]\s*\)/g)];
  return all.length ? all[all.length - 1][1] : null;
}

function problems(): string[] {
  const out: string[] = [];
  for (const file of files('src')) {
    const src = readFileSync(file, 'utf8');
    // 이름 없는 organizations 내장 — 'organizations(칸' · 'organizations!inner(칸' · 'alias:organizations(칸'(빈 괄호는 함수 호출이라 뺀다)
    for (const m of src.matchAll(/(?<![A-Za-z_.])organizations(!inner)?\s*\(\s*[A-Za-z*]/g)) {
      const from = nearestFrom(src, m.index!);
      if (from === null) continue; // 조회가 아닌 곳(함수 이름 등)
      if (!ORG_EMBED_OK.has(from)) out.push(`${file}: from('${from}')의 organizations 내장에 ${FKEY}가 없음`);
    }
    for (const m of src.matchAll(/(?<![A-Za-z_.])departments(!inner)?\s*\(\s*[A-Za-z*]/g)) {
      if (nearestFrom(src, m.index!) === 'organizations') out.push(`${file}: from('organizations')의 departments 내장에 ${FKEY}가 없음`);
    }
  }
  return out;
}

describe('기관 ↔ 부서 내장', () => {
  it('두 표 사이 관계가 둘이라 이름 없이 내장하지 않는다', () => {
    expect(problems()).toEqual([]);
  });

  it('고친 여섯 곳은 외래 키 이름을 적는다', () => {
    const want: [string, string][] = [
      ['src/app/api/super/organizations/[id]/route.ts', `departments${FKEY} (id, name, slug)`],
      ['src/app/api/admin/invite/route.ts', `organizations${FKEY}(name)`],
      ['src/lib/dormant-lock.ts', `organizations${FKEY}(dormant_lock_days`],
      ['src/lib/signup-org.ts', `organizations${FKEY}(name, status)`],
      ['src/lib/user-seats.ts', `organizations${FKEY}!inner(max_users)`],
      ['src/lib/share-switch.ts', `organization:organizations${FKEY}(`],
    ];
    for (const [file, text] of want) expect(readFileSync(file, 'utf8'), file).toContain(text);
  });

  it('두 번째 관계가 정말 있다(이 시험이 지키는 까닭)', () => {
    const sql = readFileSync('supabase/migrations/0141_sso_link_login.sql', 'utf8');
    expect(sql).toMatch(/sso_provision_department_id[^;]*REFERENCES\s+(public\.)?departments/i);
  });
});
