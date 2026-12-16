// 직원 바로 묻기 '저장'이 켜기를 늘 거절하던 것(2026-12-16, 운영에서 찾음)
// 설정 저장은 열쇠 칸을 쓰지 않는다(batch-0449 M2 — 다른 탭에서 새로 만든 링크를 되돌리지 않게). 그런데 쓰기가
// upsert(INSERT … ON CONFLICT)라 Postgres가 기존 행과 합치기 전에 제안 행(켜짐·열쇠 없음)을
// CHECK staff_ask_settings_enabled_pair로 거절했다(23514 → 화면 '저장하지 못했습니다').
// 가짜 upsert는 기존 행과 합쳐 버려 이 꼴을 못 봤다 — 실제 DB로 그 SQL을 돌려 본다.
import { describe, expect, it } from 'vitest';
import pg from 'pg';
import { saveStaffSettings, writeStaffSettings, type StaffAdminDeps, type StaffSettingsDbRow } from '@/lib/staff-ask/admin';
import type { StaffAgent } from '@/lib/staff-ask/service';

const ORG = '11111111-1111-4111-8111-111111111111';
const RULE = '22222222-2222-4222-8222-222222222222';
const HASH = 'a'.repeat(64);
const NOW = '2026-12-16T08:00:00.000Z';

const rule: StaffAgent = {
  id: RULE, name: '기관 규정 안내 비서', description: null, department_id: 'd', model_id: null, system_prompt: null, organization_id: ORG, tier: 'official', visibility: 'organization',
  is_active: true, is_published: true, deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} },
};

/** 설정 저장이 실제로 보내는 행 */
async function savedRow(input: Record<string, unknown>): Promise<Omit<StaffSettingsDbRow, 'key_hash'>> {
  let out: Omit<StaffSettingsDbRow, 'key_hash'> | null = null;
  const deps: StaffAdminDeps = {
    loadSettings: async () => ({ organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: HASH, agent_ids: [RULE], daily_cap: 1000 }),
    loadOrgAgents: async () => [rule],
    countToday: async () => 0,
    countResults: async () => ({ answered: 0, noSource: 0, unfinished: 0, rejected: 0, unavailable: 0 }),
    docCounts: async () => new Map(),
    upsert: async (r) => { out = r; },
    now: () => Date.parse(NOW),
  };
  expect(await saveStaffSettings(ORG, input, deps)).toMatchObject({ ok: true });
  return out!;
}

/** 부른 순서를 적는 가짜 클라이언트 — update가 몇 행을 바꿨는지 고른다 */
function fakeClient(updatedRows: number) {
  const calls: { op: string; arg?: unknown; filter?: [string, unknown] }[] = [];
  const client = {
    from: () => ({
      update: (patch: unknown) => ({
        eq: (col: string, val: unknown) => ({
          select: async () => { calls.push({ op: 'update', arg: patch, filter: [col, val] }); return { data: Array.from({ length: updatedRows }, () => ({ organization_id: val })), error: null }; },
        }),
      }),
      upsert: async (row: unknown) => { calls.push({ op: 'upsert', arg: row }); return { error: null }; },
    }),
  };
  return { client, calls };
}

describe('writeStaffSettings — 설정 저장은 UPDATE로', () => {
  it('설정 행이 있으면 UPDATE 한 번 — 열쇠 칸은 보내지 않는다', async () => {
    const row = await savedRow({ enabled: true, reason: '내부 규정 비서 사용', agentIds: [RULE], dailyCap: 1000 });
    const { client, calls } = fakeClient(1);
    await writeStaffSettings(client, row, NOW);
    expect(calls.map((c) => c.op)).toEqual(['update']);
    expect(calls[0].filter).toEqual(['organization_id', ORG]);
    expect(calls[0].arg).toMatchObject({ enabled: true, enabled_reason: '내부 규정 비서 사용', updated_at: NOW });
    expect(calls[0].arg).not.toHaveProperty('key_hash');
    expect(calls[0].arg).not.toHaveProperty('organization_id');
  });
  it('바꾼 행이 없으면(설정 행이 아직 없음) 넣는다', async () => {
    const row = await savedRow({ enabled: false, agentIds: [RULE], dailyCap: 500 });
    const { client, calls } = fakeClient(0);
    await writeStaffSettings(client, row, NOW);
    expect(calls.map((c) => c.op)).toEqual(['update', 'upsert']);
  });
  it('열쇠를 싣는 쓰기(링크 만들기)는 예전처럼 upsert', async () => {
    const { client, calls } = fakeClient(1);
    await writeStaffSettings(client, { organization_id: ORG, enabled: false, enabled_at: null, enabled_reason: null, key_hash: HASH, agent_ids: [RULE], daily_cap: 1000 }, NOW);
    expect(calls.map((c) => c.op)).toEqual(['upsert']);
  });
  it('오류는 던진다(라우트가 503)', async () => {
    const client = { from: () => ({ update: () => ({ eq: () => ({ select: async () => ({ data: null, error: { code: 'XX000' } }) }) }) }) };
    await expect(writeStaffSettings(client, await savedRow({ enabled: false, agentIds: [RULE] }), NOW)).rejects.toMatchObject({ code: 'XX000' });
  });
});

const DB = process.env.WORK_TEST_DATABASE_URL;
describe.skipIf(!DB)('실제 DB — 링크만 만든 기관을 켠다', () => {
  /** writeStaffSettings가 내는 두 요청을 PostgREST와 같은 SQL로 */
  function pgClient(c: pg.Client) {
    return {
      from: () => ({
        update: (patch: Record<string, unknown>) => ({
          eq: (col: string, val: unknown) => ({
            select: async () => {
              const keys = Object.keys(patch);
              try {
                const r = await c.query(`UPDATE staff_ask_settings SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE ${col} = $1 RETURNING organization_id`, [val, ...keys.map((k) => patch[k])]);
                return { data: r.rows, error: null };
              } catch (e) { return { data: null, error: e }; }
            },
          }),
        }),
        upsert: async (row: Record<string, unknown>) => {
          const keys = Object.keys(row);
          try {
            await c.query(`INSERT INTO staff_ask_settings (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})
              ON CONFLICT (organization_id) DO UPDATE SET ${keys.filter((k) => k !== 'organization_id').map((k) => `${k} = EXCLUDED.${k}`).join(', ')}`, keys.map((k) => row[k]));
            return { error: null };
          } catch (e) { return { error: e }; }
        },
      }),
    };
  }

  it('켜는 저장이 CHECK에 걸리지 않고, 열쇠는 그대로 남는다', async () => {
    const c = new pg.Client(DB); await c.connect();
    await c.query('BEGIN');
    try {
      const { rows: [o] } = await c.query(`INSERT INTO organizations (name) VALUES ('staff-ask-save') RETURNING id`);
      await c.query(`INSERT INTO staff_ask_settings (organization_id, enabled, key_hash) VALUES ($1, false, $2)`, [o.id, HASH]);
      const row = { ...(await savedRow({ enabled: true, reason: '내부 규정 비서 사용', agentIds: [RULE], dailyCap: 1000 })), organization_id: o.id, agent_ids: [] };
      // 예전 길(upsert)은 같은 행으로 23514에 걸린다 — 이 시험이 무엇을 막는지 남긴다
      await c.query('SAVEPOINT old');
      await expect(pgClient(c).from().upsert({ ...row, updated_at: NOW }).then((r) => { if (r.error) throw r.error; })).rejects.toMatchObject({ code: '23514' });
      await c.query('ROLLBACK TO SAVEPOINT old');
      await writeStaffSettings(pgClient(c), row, NOW);
      const { rows: [after] } = await c.query(`SELECT enabled, enabled_reason, key_hash FROM staff_ask_settings WHERE organization_id = $1`, [o.id]);
      expect(after).toEqual({ enabled: true, enabled_reason: '내부 규정 비서 사용', key_hash: HASH });
    } finally {
      await c.query('ROLLBACK'); await c.end();
    }
  });
});
