// 직원 바로 묻기(0143) — 관리자 화면의 최근 30일 결과(2026-12-15)
// 질문 글을 서버에 남기지 않아, 관리자는 규정 파일이 직원 질문을 받쳐 주는지 알 길이 없었다 — 결과별 수만 보인다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { loadStaffAdmin, type StaffAdminDeps, type StaffSettingsDbRow } from '@/lib/staff-ask/admin';
import { staffRecentNote, type StaffRecent } from '@/lib/staff-ask/spec';

const ORG = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-12-15T03:00:00Z');

function deps(countResults: StaffAdminDeps['countResults']): StaffAdminDeps {
  return {
    loadSettings: async () => null as StaffSettingsDbRow | null,
    loadOrgAgents: async () => [],
    countToday: async () => 0,
    countResults,
    docCounts: async () => new Map(),
    upsert: async () => {},
    now: () => NOW,
  };
}

const zero: StaffRecent = { answered: 0, noSource: 0, unfinished: 0, rejected: 0, unavailable: 0 };

describe('최근 30일 결과', () => {
  it('30일 전부터 세고, 답하는 중인 줄은 10분 넘은 것만 끝까지 받지 못함으로 센다', async () => {
    const calls: [string, string][] = [];
    const v = await loadStaffAdmin(ORG, deps(async (_org, since, stuck) => { calls.push([since, stuck]); return { ...zero, answered: 4, noSource: 1 }; }));
    expect(calls).toEqual([[new Date(NOW - 30 * 86400000).toISOString(), new Date(NOW - 600000).toISOString()]]);
    expect(v.recent).toEqual({ ...zero, answered: 4, noSource: 1 });
  });
  it('못 읽으면 0이 아니라 null — 설정 보기는 그대로', async () => {
    const v = await loadStaffAdmin(ORG, deps(async () => { throw new Error('db'); }));
    expect(v.recent).toBeNull();
    expect(v.dailyCap).toBeGreaterThan(0);
  });
  it('함수를 부르다 곧바로 던져도 null', async () => {
    const v = await loadStaffAdmin(ORG, deps((() => { throw new Error('sync'); }) as unknown as StaffAdminDeps['countResults']));
    expect(v.recent).toBeNull();
  });
});

describe('근거를 못 찾은 질문이 많을 때 알림', () => {
  it('5번 이상 답한 질문 중 20% 이상이면 알린다', () => {
    expect(staffRecentNote({ ...zero, answered: 4, noSource: 1 })).toContain('20%');
    expect(staffRecentNote({ ...zero, answered: 8, noSource: 2 })).toContain('규정이 아직 올라오지 않았을 수');
  });
  it('적거나 드물면 알리지 않는다 — 막힘·오류·끊김은 비율에 넣지 않음', () => {
    expect(staffRecentNote({ ...zero, answered: 2, noSource: 2 })).toBeNull();
    expect(staffRecentNote({ ...zero, answered: 9, noSource: 1 })).toBeNull();
    expect(staffRecentNote({ answered: 9, noSource: 1, unfinished: 50, rejected: 50, unavailable: 50 })).toBeNull();
  });
});

describe('화면', () => {
  const src = readFileSync('src/components/admin/StaffAskPanel.tsx', 'utf8');
  it('결과별 수를 보이고, 못 읽으면 0이 아니라 읽지 못함', () => {
    expect(src).toContain('4. 최근 30일 직원 질문');
    expect(src).toContain('근거 문서를 못 찾은 답');
    expect(src).toMatch(/loaded\.recent \? \(/);
    expect(src).toContain('지금 읽지 못했습니다');
  });
  it('저장소는 결과마다 수만 센다(행을 읽지 않음)', () => {
    const admin = readFileSync('src/lib/staff-ask/admin.ts', 'utf8');
    const body = admin.slice(admin.indexOf('async countResults('), admin.indexOf('async docCounts('));
    expect(body).toContain("head: true");
    expect(body).toContain(".lt('created_at', before)");
  });
});
