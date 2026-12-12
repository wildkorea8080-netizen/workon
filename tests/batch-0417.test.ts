// 직위·연락처 자동 채우기(2026-12-12) — 그룹웨어 링크의 직위·전화, CSV 일괄 등록의 직책·연락처, 옛 직책 칸(position) 읽기
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('작성자 정보의 직위', () => {
  it("'내 정보' 직위가 없으면 CSV가 예전부터 적던 직책(users.position)을 쓴다", () => {
    const src = read('src/lib/writer-context.ts');
    expect(src).toContain("select('full_name, email, job_title, position, phone')");
    expect(src).toContain('cleanLine(u?.job_title ?? u?.position, 30)');
  });
  it("'내 정보' 저장은 옛 직책 칸도 같게(비우면 둘 다 지움)", () => {
    expect(read('src/app/api/my/profile/route.ts')).toContain('.update({ job_title: parsed.jobTitle, position: parsed.jobTitle, phone: parsed.phone })');
  });
});

describe('CSV 일괄 등록', () => {
  const route = read('src/app/api/admin/bulk-register/route.ts');
  const ui = read('src/components/admin/CsvRegisterTab.tsx');
  it('직책은 position·job_title 둘 다, 연락처는 phone으로', () => {
    expect(route).toContain('position: cleanLine(row.직책, JOB_TITLE_MAX)');
    expect(route).toContain('job_title: cleanLine(row.직책, JOB_TITLE_MAX)');
    expect(route).toContain('phone: cleanLine(row.연락처, PHONE_MAX)');
  });
  it('30자 넘으면 그 줄을 거절(서버·화면 모두)', () => {
    expect(route).toContain('직책은 ${JOB_TITLE_MAX}자 이내');
    expect(route).toContain('연락처는 ${PHONE_MAX}자 이내');
    expect(ui).toContain('연락처는 ${PHONE_MAX}자 이내');
    expect(ui).toContain("연락처: r['연락처'] ?? ''");
  });
  it('양식 파일에 연락처 칸', () => {
    const head = read('public/templates/직원등록양식.csv').replace(/^﻿/, '').split(/\r?\n/)[0];
    expect(head).toBe('부서명,상위부서명,직원이름,이메일,직책,연락처,권한');
  });
});

describe('그룹웨어 링크의 빈 칸 채우기', () => {
  it('DB는 비어 있는 칸만 바꾼다', () => {
    const io = read('src/lib/sso-link-io.ts');
    expect(io).toContain(".update({ [column]: value }).eq('id', userId).is(column, null)");
    expect(io).toContain('job_title: jobTitle ?? null, phone: phone ?? null');
  });
  it('규격 문서에 title·phone', () => {
    const doc = read('docs/GROUPWARE_LINK_LOGIN.md');
    expect(doc).toContain('| `title` | 아니오 |');
    expect(doc).toContain('| `phone` | 아니오 |');
  });
});
