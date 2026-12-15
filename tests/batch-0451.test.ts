// 직원 바로 묻기(0143) — 관리자 화면에 비서마다 읽힌 규정 파일 수(2026-12-15)
// 규정 파일을 올리기 전에 직원 창을 켜면 모든 질문이 '문서에서 찾지 못했습니다'로만 끝나는데 관리자는 까닭을 알 수 없었다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { loadStaffAdmin, type StaffAdminDeps, type StaffDocCounts, type StaffSettingsDbRow } from '@/lib/staff-ask/admin';
import type { StaffAgent } from '@/lib/staff-ask/service';

const ORG = '11111111-1111-4111-8111-111111111111';
const RULE = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';

const agent = (id: string, name: string): StaffAgent => ({
  id, name, description: null, department_id: 'd', model_id: null, system_prompt: null, organization_id: ORG, tier: 'official', visibility: 'organization',
  is_active: true, is_published: true, deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} },
});

function deps(docCounts: StaffAdminDeps['docCounts']) {
  const asked: string[][] = [];
  const d: StaffAdminDeps = {
    loadSettings: async () => null as StaffSettingsDbRow | null,
    loadOrgAgents: async () => [agent(RULE, '기관 규정 안내 비서'), agent(OTHER, '복무 비서')],
    countToday: async () => 0,
    docCounts: async (ids) => { asked.push(ids); return docCounts(ids); },
    upsert: async () => {},
    now: () => Date.parse('2026-12-15T03:00:00Z'),
  };
  return { d, asked };
}

describe('비서마다 규정 파일 수', () => {
  it('고를 수 있는 비서마다 읽힘·읽는 중·못 읽음 수를 싣는다(없는 비서는 0)', async () => {
    const counts = new Map<string, StaffDocCounts>([[RULE, { ready: 3, reading: 1, failed: 2 }]]);
    const { d, asked } = deps(async () => counts);
    const v = await loadStaffAdmin(ORG, d);
    expect(asked).toEqual([[RULE, OTHER]]);
    expect(v.choices.find((c) => c.id === RULE)?.docs).toEqual({ ready: 3, reading: 1, failed: 2 });
    expect(v.choices.find((c) => c.id === OTHER)?.docs).toEqual({ ready: 0, reading: 0, failed: 0 });
  });
  it('수를 못 읽으면 0이 아니라 null(화면은 확인 못 함) — 설정 보기는 그대로', async () => {
    const { d } = deps(async () => { throw new Error('db'); });
    const v = await loadStaffAdmin(ORG, d);
    expect(v.choices.map((c) => c.docs)).toEqual([null, null]);
    expect(v.agentIds).toEqual([RULE]);
  });
  it('고를 비서가 없으면 묻지 않는다', async () => {
    const { d, asked } = deps(async () => new Map());
    d.loadOrgAgents = async () => [];
    await loadStaffAdmin(ORG, d);
    expect(asked).toEqual([]);
  });
});

describe('운영 의존 — 지금 판만 센다', () => {
  const src = readFileSync('src/lib/staff-ask/admin.ts', 'utf8');
  it('documents를 비서 id로 읽고 지난 판은 빼고 상태로 가른다', () => {
    const block = src.slice(src.indexOf('async docCounts('));
    expect(block).toMatch(/\.from\('documents'\)/);
    expect(block).toMatch(/\.in\('agent_id'/);
    expect(block).toMatch(/\.is\('retired_at', null\)/);
    expect(block).toMatch(/noda_status/);
  });
});

describe('화면', () => {
  const ui = readFileSync('src/components/admin/StaffAskPanel.tsx', 'utf8');
  it('고른 비서에 읽힌 규정 파일이 없으면 까닭을 알린다', () => {
    expect(ui).toMatch(/STAFF_ASK_NO_DOCS_WARNING/);
    expect(ui).toMatch(/docs\.ready === 0/);
    expect(ui).toMatch(/확인 못 함/);
  });
});
