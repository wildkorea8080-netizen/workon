import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import JSZip from 'jszip';
import { adoptionRows, readAdoptionStats, formatAdoptionValue } from '@/lib/adoption-report';
import { adoptionHwpxHeaders, adoptionReportHwpxFile, buildAdoptionReportHwpx, monthLabel } from '@/lib/adoption-report-hwpx';
import { checkPackage } from '@/lib/work/documents/package-check';

/**
 * 월별 도입 현황 보고서를 한글 파일로(2026-12-25, 3차 묶음 C8) — 화면·CSV와 같은 줄을 표준 보고서 양식의 표로 넣는다(모델 없음).
 * 같은 묶음: 직원 바로 묻기 답변 수 한 줄(규정 비서만 쓰는 기관은 그 밖의 숫자가 거의 0이다),
 * 그 수를 세려고 이어 물을 질문 호출의 사용 기록에 표시(kind)를 남긴다.
 */

const template = readFileSync('assets/templates/report.hwpx');
const stats = (over: Record<string, number> = {}) => readAdoptionStats({
  registered_users: 40, active_users: 12, regular_users: 5, chat_messages: 310, conversations: 90, app_runs: 7, apps_used: 3,
  documents_generated: 4, tasks_created: 6, tasks_completed: 2, artifacts: 5, edit_versions: 3, revision_requests: 1,
  completed_versions: 4, completed_median_hours: 20, saved_minutes_reported: 90, saved_reports: 3, cost_krw: 12345, ...over,
});
const rows = adoptionRows(stats(), stats({ active_users: 10, chat_messages: 200 }), { value: 57, previous: 30 });
const input = (over: Record<string, unknown> = {}) => ({
  month: '2026-12', previous: '2026-11', rows, departments: 3, partial: false, organizationName: '가상협회',
  createdAt: new Date('2026-12-25T03:00:00Z'), ...over,
});

describe('도입 현황 줄 — 직원 바로 묻기', () => {
  it('수를 주면 사용 묶음에 한 줄을 더하고, 주지 않으면 예전 줄 그대로다', () => {
    const plain = adoptionRows(stats(), stats());
    expect(plain.some((r) => r.key === 'staff_ask_answers')).toBe(false);
    const row = rows.find((r) => r.key === 'staff_ask_answers')!;
    expect(row.group).toBe('사용');
    expect(row.value).toBe(57);
    expect(row.previous).toBe(30);
    expect(rows.length).toBe(plain.length + 1);
    // 사용 묶음 안에 놓인다(묶음이 갈라지지 않게)
    const i = rows.indexOf(row);
    expect(rows[i - 1].group).toBe('사용');
  });
});

describe('도입 현황 한글 파일', () => {
  it('달 이름', () => {
    expect(monthLabel('2026-12')).toBe('2026년 12월');
    expect(monthLabel('2026-03')).toBe('2026년 3월');
  });

  it('표준 양식에 숫자 표와 읽는 법 표를 넣고, 넣은 글이 모두 들어간 올바른 HWPX다', async () => {
    const bytes = await buildAdoptionReportHwpx(template, input());
    const checked = await checkPackage(bytes, {
      format: 'hwpx',
      values: ['AI 도입 현황 — 2026년 12월', '가상협회', 'AI를 쓴 직원', '12명', '직원 바로 묻기 답변', '57건', '12,345원', '읽는 법'],
    });
    expect(checked.valid).toBe(true);
    const zip = await JSZip.loadAsync(bytes);
    const section = await zip.file('Contents/section0.xml')!.async('string');
    expect((section.match(/<hp:tbl\b/g) ?? []).length).toBe(2);
    expect(section).not.toContain('추진 경과');
    expect(section).not.toContain('{{');
    // 화면과 같은 표기
    expect(section).toContain(formatAdoptionValue('percent', 12 / 40));
  });

  it('끝나지 않은 달은 그렇다고 밝힌다', async () => {
    const zip = await JSZip.loadAsync(await buildAdoptionReportHwpx(template, input({ partial: true })));
    expect(await zip.file('Contents/section0.xml')!.async('string')).toContain('아직 끝나지 않았습니다');
    const done = await JSZip.loadAsync(await buildAdoptionReportHwpx(template, input()));
    expect(await done.file('Contents/section0.xml')!.async('string')).not.toContain('아직 끝나지 않았습니다');
  });

  it('기관 이름·칸 글의 XML 글자는 글자로 들어간다', async () => {
    const bytes = await buildAdoptionReportHwpx(template, input({ organizationName: '가상<협회>&재단' }));
    const checked = await checkPackage(bytes, { format: 'hwpx', values: ['가상<협회>&재단'] });
    expect(checked.valid).toBe(true);
  });

  it('양식이 없으면 503', async () => {
    const r = await adoptionReportHwpxFile(input(), async () => null);
    expect(r).toEqual({ ok: false, status: 503, message: '기본 한글 양식이 준비되지 않았습니다.' });
    const ok = await adoptionReportHwpxFile(input(), async () => template);
    expect(ok.ok).toBe(true);
  });

  it('내려받는 이름', () => {
    const h = adoptionHwpxHeaders('2026-12');
    expect(h['Content-Type']).toBe('application/hwp+zip');
    expect(decodeURIComponent(h['Content-Disposition'])).toContain('도입현황-2026-12.hwpx');
    expect(h['Cache-Control']).toBe('no-store');
  });
});

describe('라우트·기록·화면', () => {
  const route = readFileSync('src/app/api/admin/adoption-report/route.ts', 'utf8');
  it('한글 파일은 같은 라우트의 format=hwpx — 관리자 검사 뒤에', () => {
    expect(route).toMatch(/format'\) === 'hwpx'/);
    expect(route.indexOf('isAdminSession')).toBeLessThan(route.indexOf('adoptionReportHwpxFile'));
    // 직원 바로 묻기 답변 수 — 이어 물을 질문 호출(kind 표시)은 빼고, 관리 범위 부서로
    expect(route).toMatch(/\.eq\('action', 'staff_ask'\)/);
    expect(route).toMatch(/\.is\('details->>kind', null\)/);
    expect(route).toMatch(/\.in\('department_id', actor\.managedDepartmentIds\)/);
  });

  it('이어 물을 질문 호출의 사용 기록에는 표시를 남긴다(답변 수와 섞이지 않게)', () => {
    const service = readFileSync('src/lib/staff-ask/service.ts', 'utf8');
    const deps = readFileSync('src/lib/staff-ask/deps.ts', 'utf8');
    expect(service).toMatch(/logUsage\(agent\.department_id, agent\.id, follow\.usage, 'follow_up'\)/);
    expect(deps).toMatch(/kind \? \{ kind \} : \{\}/);
  });

  it('화면은 받아 본 뒤 저장하고 거절을 알린다', () => {
    const ui = readFileSync('src/components/admin/AdoptionReport.tsx', 'utf8');
    expect(ui).toContain('format=hwpx');
    expect(ui).toContain('한글 파일');
    expect(ui).toContain('serverErrorText');
  });
});
