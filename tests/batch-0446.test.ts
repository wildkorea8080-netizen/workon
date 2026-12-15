// 직원 바로 묻기 링크(2026-12-15, 0143) — 열쇠 꼴·고를 수 있는 비서·관리자 설정 검사·마이그레이션
import { randomUUID } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isStaffAgentChoice, isStaffKey, parseStaffSettings, type StaffAgentRow } from '@/lib/staff-ask/spec';

const ORG = '11111111-1111-4111-8111-111111111111';
const A1 = '22222222-2222-4222-8222-222222222222';

const good = (over: Partial<StaffAgentRow> = {}): StaffAgentRow => ({
  id: A1, organization_id: ORG, tier: 'official', visibility: 'organization', is_active: true, is_published: true,
  deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} }, ...over,
});

describe('열쇠 꼴', () => {
  it('43자 base64url만', () => {
    expect(isStaffKey('A'.repeat(43))).toBe(true);
    expect(isStaffKey('a-_9'.repeat(10) + 'abc')).toBe(true);
    expect(isStaffKey('A'.repeat(42))).toBe(false);
    expect(isStaffKey('A'.repeat(42) + '+')).toBe(false);
    expect(isStaffKey('A'.repeat(42) + ' ')).toBe(false);
    expect(isStaffKey(null)).toBe(false);
  });
});

describe('고를 수 있는 비서', () => {
  it('조건을 모두 맞춘 공식 비서', () => expect(isStaffAgentChoice(good(), ORG)).toBe(true));
  it.each([
    ['다른 기관', { organization_id: '33333333-3333-4333-8333-333333333333' }],
    ['부서 비서', { tier: 'department' }],
    ['시민 비서', { tier: 'public' }],
    ['부서 공개', { visibility: 'department' }],
    ['꺼짐', { is_active: false }],
    ['미노출', { is_published: false }],
    ['지움', { deleted_at: '2026-12-01T00:00:00Z' }],
    ['링크형', { agent_type: 'link' }],
    ['입력형 앱', { app_definition: { steps: [] } }],
    ['문서 찾기 없음', { capabilities: { public_data: { connectors: ['law'] } } }],
    ['능력 없음', { capabilities: null }],
  ] as const)('%s → 거짓', (_n, over) => expect(isStaffAgentChoice(good(over as Partial<StaffAgentRow>), ORG)).toBe(false));
  it('null → 거짓', () => expect(isStaffAgentChoice(null, ORG)).toBe(false));
});

describe('관리자 설정 검사', () => {
  it('켤 때 사유 필요', () => {
    expect(parseStaffSettings({ enabled: true, agentIds: [A1] }).ok).toBe(false);
    const r = parseStaffSettings({ enabled: true, reason: ' 규정 안내 시작 ', agentIds: [A1] });
    expect(r.ok && r.value).toEqual({ enabled: true, reason: '규정 안내 시작', agentIds: [A1], dailyCap: 1000 });
  });
  it('비서 11개·uuid 아님은 실패, 겹친 id는 하나로', () => {
    const many = Array.from({ length: 11 }, () => randomUUID());
    expect(parseStaffSettings({ enabled: false, agentIds: many }).ok).toBe(false);
    expect(parseStaffSettings({ enabled: false, agentIds: ['x'] }).ok).toBe(false);
    const r = parseStaffSettings({ enabled: false, agentIds: [A1, A1.toUpperCase()] });
    expect(r.ok && r.value.agentIds).toEqual([A1]);
  });
  it('켤 때 비서가 없으면 실패', () => expect(parseStaffSettings({ enabled: true, reason: '사유', agentIds: [] }).ok).toBe(false));
  it('하루 상한 1~20000', () => {
    expect(parseStaffSettings({ enabled: false, dailyCap: 0 }).ok).toBe(false);
    expect(parseStaffSettings({ enabled: false, dailyCap: 20001 }).ok).toBe(false);
    expect(parseStaffSettings({ enabled: false, dailyCap: 1.5 }).ok).toBe(false);
    const r = parseStaffSettings({ enabled: false, dailyCap: 20000 });
    expect(r.ok && r.value.dailyCap).toBe(20000);
  });
});

const MIG = 'supabase/migrations/0143_staff_ask.sql';

describe('0143 마이그레이션 글', () => {
  it('표 둘 RLS·잠금 차지·두 함수에 staff_ask', () => {
    expect(existsSync(MIG)).toBe(true);
    const sql = readFileSync(MIG, 'utf8');
    expect(sql).toMatch(/staff_ask_claim/);
    expect(sql).toMatch(/pg_advisory_xact_lock/);
    expect(sql.match(/ENABLE ROW LEVEL SECURITY/g)?.length).toBe(2);
    const spend = sql.slice(sql.indexOf('department_spend_krw'));
    expect(spend).toMatch(/action NOT IN \('public_ask', 'staff_ask'\)/);
    expect(sql).toMatch(/action IN \('chat_message', 'public_ask', 'staff_ask'\)/);
    // 질문·답 글 칸이 없다
    const logs = sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.staff_ask_logs'), sql.indexOf('CREATE INDEX', sql.indexOf('staff_ask_logs')));
    expect(logs).not.toMatch(/\bquestion\b|\banswer\b|ip_hash/);
  });
});

const dbUrl = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!dbUrl)('0143 — 표와 함수(시험 DB)', () => {
  let db: pg.Client;
  const org = randomUUID();
  const dept = randomUUID();
  beforeAll(async () => { db = new pg.Client({ connectionString: dbUrl }); await db.connect(); });
  afterAll(async () => { await db?.end(); });

  it('하루 상한 2 → ok, ok, capped, 켤 때 열쇠·사유 필요', async () => {
    await db.query('BEGIN');
    try {
      await db.query('INSERT INTO organizations (id, name) VALUES ($1, $2)', [org, '0143 기관']);
      await db.query('INSERT INTO departments (id, name, slug, organization_id) VALUES ($1, $2, $3, $4)', [dept, '총무팀', `d-${dept.slice(0, 8)}`, org]);
      const agent = (await db.query("INSERT INTO agents (name, department_id, organization_id, tier, visibility) VALUES ('규정', $1, $2, 'official', 'organization') RETURNING id", [dept, org])).rows[0].id;
      const day = new Date(Date.now() - 60_000).toISOString();
      const claim = async () => (await db.query('SELECT staff_ask_claim($1, $2, $3, $4) AS r', [org, agent, day, 2])).rows[0].r;
      expect((await claim()).status).toBe('ok');
      expect((await claim()).status).toBe('ok');
      expect((await claim()).status).toBe('capped');
      await db.query('SAVEPOINT s');
      await expect(db.query('INSERT INTO staff_ask_settings (organization_id, enabled) VALUES ($1, true)', [org])).rejects.toThrow();
      await db.query('ROLLBACK TO SAVEPOINT s');
      await db.query("INSERT INTO staff_ask_settings (organization_id, enabled, enabled_at, enabled_reason, key_hash, agent_ids) VALUES ($1, true, now(), '시작', $2, ARRAY[$3]::uuid[])", [org, 'c'.repeat(64), agent]);
    } finally {
      await db.query('ROLLBACK');
    }
  });
});
