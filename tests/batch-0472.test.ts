import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { randomUUID } from 'crypto';
import pg from 'pg';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => {}) }));

import {
  HANDOFF_CONTACT_MAX, HANDOFF_DAILY_CAP, HANDOFF_MESSAGES, HANDOFF_NAME_MAX, HANDOFF_QUESTION_MAX, HANDOFF_TOTAL_CAP,
  HANDOFF_WINDOW_HOURS, parseHandoffInput,
} from '@/lib/staff-ask/handoff-spec';
import { submitHandoff, type HandoffAddArgs, type HandoffAddStatus } from '@/lib/staff-ask/handoff';

/**
 * 2026-12-24 (A4, 0145) — 직원 창에서 근거를 못 찾은 질문을 담당자에게 남기기.
 * 로그인 없는 창에서 글을 저장하는 길이라: 실제 답 하나에 한 번·하루/전체 상한·개인정보 차단. 누르지 않으면 아무것도 남지 않는다.
 */
const LOG = '11111111-2222-4333-8444-555555555555';
const ORG = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('입력 다듬기', () => {
  it('질문·이름·연락처를 다듬어 받는다 — 빈 이름·연락처는 null', () => {
    const r = parseHandoffInput({ logId: LOG.toUpperCase(), question: '  육아휴직  중\u200b 성과급은\n\n어떻게 되나요? ', name: ' 김 주무관 ', contact: '' });
    expect(r).toEqual({ ok: true, value: { logId: LOG, question: '육아휴직 중 성과급은\n어떻게 되나요?', name: '김 주무관', contact: null } });
  });
  it('기록 번호가 uuid가 아니거나 질문이 비었거나 길면 거절', () => {
    expect(parseHandoffInput({ logId: 'x', question: '질문' })).toEqual({ ok: false, message: HANDOFF_MESSAGES.notEligible });
    expect(parseHandoffInput({ logId: LOG, question: '   ' })).toEqual({ ok: false, message: HANDOFF_MESSAGES.badQuestion });
    expect(parseHandoffInput({ logId: LOG, question: 'ㄱ'.repeat(HANDOFF_QUESTION_MAX + 1) })).toEqual({ ok: false, message: HANDOFF_MESSAGES.badQuestion });
    expect(parseHandoffInput({ logId: LOG, question: '질문', name: 'ㄱ'.repeat(HANDOFF_NAME_MAX + 1) }).ok).toBe(false);
    expect(parseHandoffInput({ logId: LOG, question: '질문', contact: 'ㄱ'.repeat(HANDOFF_CONTACT_MAX + 1) }).ok).toBe(false);
    expect(parseHandoffInput({ logId: LOG, question: 3 }).ok).toBe(false);
  });
  it('주민등록번호·카드번호 꼴은 받지 않는다 — 찾은 값은 안내에 싣지 않는다', () => {
    const r = parseHandoffInput({ logId: LOG, question: '제 주민번호 900101-1234567 로 조회되나요?' });
    expect(r).toEqual({ ok: false, message: HANDOFF_MESSAGES.personalInfo });
    expect(JSON.stringify(r)).not.toContain('900101');
    expect(parseHandoffInput({ logId: LOG, question: '질문', contact: '900101-1234567' }).ok).toBe(false);
  });
  it('이름·연락처에 보이지 않는 글자를 끼운 번호도 막는다(검토에서 찾은 것) — 끼운 글자는 띄어쓰기가 아니라 없는 것으로', () => {
    expect(parseHandoffInput({ logId: LOG, question: '질문', contact: '900101-1\u200b234567' })).toEqual({ ok: false, message: HANDOFF_MESSAGES.personalInfo });
    expect(parseHandoffInput({ logId: LOG, question: '질문', name: '김\u200b주무관' })).toMatchObject({ ok: true, value: { name: '김주무관' } });
  });
  it('연락처의 휴대전화는 받는다 — 적으라고 만든 칸이다', () => {
    expect(parseHandoffInput({ logId: LOG, question: '질문입니다', contact: '010-1234-5678 / 내선 123' }).ok).toBe(true);
  });
  it('상한 값', () => {
    expect([HANDOFF_QUESTION_MAX, HANDOFF_NAME_MAX, HANDOFF_CONTACT_MAX, HANDOFF_DAILY_CAP, HANDOFF_TOTAL_CAP, HANDOFF_WINDOW_HOURS]).toEqual([500, 40, 100, 50, 500, 24]);
  });
});

describe('남기기', () => {
  const NOW = Date.parse('2026-12-24T03:00:00Z'); // 한국 12:00
  const run = async (status: HandoffAddStatus | 'throw', body: Record<string, unknown> = { logId: LOG, question: '질문입니다' }) => {
    const calls: HandoffAddArgs[] = [];
    const r = await submitHandoff(ORG, body, {
      add: async (a) => { calls.push(a); if (status === 'throw') throw new Error('db'); return status; },
      now: () => NOW,
    });
    return { r, calls };
  };
  it('받으면 ok — 함수에 기관·기록 번호·다듬은 글·24시간 전·오늘(한국) 시작·상한을 넘긴다', async () => {
    const { r, calls } = await run('ok', { logId: LOG, question: ' 질문입니다 ', name: '김', contact: '내선 12' });
    expect(r).toEqual({ ok: true });
    expect(calls).toEqual([{
      orgId: ORG, logId: LOG, question: '질문입니다', name: '김', contact: '내선 12',
      since: new Date(NOW - 24 * 3600_000).toISOString(), dayStart: '2026-12-23T15:00:00.000Z', dailyCap: 50, totalCap: 500,
    }]);
  });
  it('함수 결과마다 응답', async () => {
    expect((await run('not_eligible')).r).toEqual({ ok: false, status: 400, message: HANDOFF_MESSAGES.notEligible });
    expect((await run('duplicate')).r).toEqual({ ok: false, status: 409, message: HANDOFF_MESSAGES.duplicate });
    expect((await run('capped')).r).toEqual({ ok: false, status: 429, message: HANDOFF_MESSAGES.capped });
    expect((await run('full')).r).toEqual({ ok: false, status: 429, message: HANDOFF_MESSAGES.capped });
  });
  it('입력이 틀리면 DB를 부르지 않는다', async () => {
    const { r, calls } = await run('ok', { logId: LOG, question: '' });
    expect(r).toEqual({ ok: false, status: 400, message: HANDOFF_MESSAGES.badQuestion });
    expect(calls).toEqual([]);
  });
  it('DB가 실패하면 던진다 — 라우트가 503으로', async () => {
    await expect(run('throw')).rejects.toThrow();
  });
});

describe('마이그레이션 0145', () => {
  const sql = readFileSync('supabase/migrations/0145_staff_ask_handoffs.sql', 'utf8');
  it('표는 RLS를 켜고 공개 키 권한이 없다, 함수는 service_role만', () => {
    expect(sql).toContain('ALTER TABLE public.staff_ask_handoffs ENABLE ROW LEVEL SECURITY');
    expect(sql).toMatch(/REVOKE ALL ON public\.staff_ask_handoffs FROM anon/);
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.staff_ask_handoff_add\([^)]*\) FROM PUBLIC/);
    expect(sql).not.toMatch(/CREATE POLICY/i);
  });
  it('답 하나에 한 번(log_id 유일), 실제 답의 기록만, 기관마다 잠금', () => {
    expect(sql).toMatch(/log_id uuid NOT NULL UNIQUE/);
    expect(sql).toMatch(/result IN \('answered', 'no_source'\) AND created_at >= p_since/);
    expect(sql).toContain('pg_advisory_xact_lock');
  });
});

describe('서버 흐름(소스)', () => {
  it('done 사건이 기록 번호를 싣는다 — 문서 없는 답·근거 없는 답·근거 있는 답 모두', () => {
    const src = readFileSync('src/lib/staff-ask/service.ts', 'utf8');
    expect(src).toMatch(/handoffId\?: string/);
    expect(src.match(/handoffId: logId/g)?.length).toBe(2);
  });
  it('남기기 라우트는 질문과 같은 자격(열쇠·IP)으로만 받는다', () => {
    const src = readFileSync('src/app/api/staff/handoff/route.ts', 'utf8');
    expect(src).toContain('staffAccessOr(request)');
    expect(src).toContain('readJsonObject(request)');
    expect(src.indexOf('staffAccessOr(request)')).toBeLessThan(src.indexOf('submitHandoff('));
  });
  it('관리자 목록·처리·지우기는 기관 전체 관리자만, 바꾸기는 대리 접근 403, 기관으로 다시 찾는다', () => {
    const list = readFileSync('src/app/api/admin/staff-ask/handoffs/route.ts', 'utf8');
    const one = readFileSync('src/app/api/admin/staff-ask/handoffs/[id]/route.ts', 'utf8');
    for (const src of [list, one]) {
      expect(src).toContain('isAdminSession(session)');
      expect(src).toContain('managesWholeOrganization');
    }
    expect(one.match(/isImpersonating/g)?.length).toBeGreaterThanOrEqual(2);
    const lib = readFileSync('src/lib/staff-ask/handoff.ts', 'utf8');
    expect(lib.match(/\.eq\('organization_id', orgId\)/g)?.length).toBeGreaterThanOrEqual(3);
  });
  it('30일 지난 것은 기록과 함께 지운다 — 기록 지우기가 실패해도 남긴 질문은 지운다(검토에서 찾은 것)', () => {
    const src = readFileSync('src/lib/staff-ask/purge.ts', 'utf8');
    expect(src).toContain("from('staff_ask_handoffs')");
    expect(src.indexOf("from('staff_ask_handoffs')")).toBeLessThan(src.indexOf("from('staff_ask_logs')"));
  });
});

describe('화면(소스)', () => {
  it('직원 창: 인용이 없는 마지막 답에만 단추, 남기기는 열쇠 머리글로', () => {
    const chat = readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8');
    expect(chat).toContain('<StaffHandoff');
    expect(chat).toMatch(/citedNumbers\(t\.answer, t\.chunks\)\.length === 0/);
    const form = readFileSync('src/components/staff-ask/StaffHandoff.tsx', 'utf8');
    expect(form).toContain("'/api/staff/handoff'");
    expect(form).toContain('STAFF_KEY_HEADER');
    expect(form).toContain('useInFlight');
  });
  it('관리자 화면: 못 읽은 목록을 없음으로 보이지 않는다', () => {
    const panel = readFileSync('src/components/admin/StaffHandoffsPanel.tsx', 'utf8');
    expect(panel).toContain('fetchOkJson');
    expect(panel).toContain('emptyListText(');
    expect(readFileSync('src/app/admin/staff-ask/page.tsx', 'utf8')).toContain('<StaffHandoffsPanel');
  });
});

const dbUrl = process.env.WORK_TEST_DATABASE_URL;

describe.skipIf(!dbUrl)('0145 — 표와 함수(시험 DB)', () => {
  let db: pg.Client;
  beforeAll(async () => { db = new pg.Client({ connectionString: dbUrl }); await db.connect(); });
  afterAll(async () => { await db?.end(); });

  it('실제 답의 기록 하나에 한 번, 기관·결과·24시간·하루 상한·전체 상한을 본다', async () => {
    const [orgA, orgB] = [randomUUID(), randomUUID()];
    const log = { noSource: randomUUID(), answered: randomUUID(), rejected: randomUUID(), old: randomUUID(), extra1: randomUUID(), extra2: randomUUID() };
    await db.query('BEGIN');
    try {
      await db.query('INSERT INTO organizations (id, name) VALUES ($1, $2), ($3, $4)', [orgA, '0145 가', orgB, '0145 나']);
      await db.query(
        `INSERT INTO staff_ask_logs (id, organization_id, result, created_at) VALUES
          ($2, $1, 'no_source', now()), ($3, $1, 'answered', now()), ($4, $1, 'rejected', now()),
          ($5, $1, 'no_source', now() - interval '2 days'), ($6, $1, 'no_source', now()), ($7, $1, 'no_source', now())`,
        [orgA, log.noSource, log.answered, log.rejected, log.old, log.extra1, log.extra2],
      );
      const add = async (org: string, logId: string, daily: number, total: number, name: string | null = null) =>
        (await db.query(
          `SELECT public.staff_ask_handoff_add($1, $2, $3, $4, $5, now() - interval '24 hours', date_trunc('day', now()), $6, $7) AS r`,
          [org, logId, '질문', name, name ? '내선 1' : null, daily, total],
        )).rows[0].r as string;
      expect(await add(orgA, log.noSource, 2, 3)).toBe('ok');
      expect(await add(orgA, log.noSource, 2, 3)).toBe('duplicate');
      expect(await add(orgB, log.answered, 2, 3)).toBe('not_eligible'); // 다른 기관의 기록
      expect(await add(orgA, log.rejected, 2, 3)).toBe('not_eligible'); // 답이 아닌 기록
      expect(await add(orgA, log.old, 2, 3)).toBe('not_eligible'); // 24시간 지남
      expect(await add(orgA, randomUUID(), 2, 3)).toBe('not_eligible'); // 없는 기록
      expect(await add(orgA, log.answered, 2, 3, '김')).toBe('ok');
      expect(await add(orgA, log.extra1, 2, 3)).toBe('capped'); // 하루 2건
      expect(await add(orgA, log.extra1, 9, 3)).toBe('ok');
      expect(await add(orgA, log.extra2, 9, 3)).toBe('full'); // 쌓인 것 3건
      const rows = await db.query('SELECT count(*)::int AS n, count(asker_name)::int AS named FROM staff_ask_handoffs WHERE organization_id = $1', [orgA]);
      expect(rows.rows[0]).toEqual({ n: 3, named: 1 });
      const rls = await db.query("SELECT relrowsecurity FROM pg_class WHERE relname = 'staff_ask_handoffs'");
      expect(rls.rows[0].relrowsecurity).toBe(true);
      await db.query('SAVEPOINT long');
      await expect(db.query('INSERT INTO staff_ask_handoffs (organization_id, log_id, question) VALUES ($1, $2, $3)', [orgA, randomUUID(), 'x'.repeat(501)])).rejects.toThrow(/staff_ask_handoffs_question/);
      await db.query('ROLLBACK TO SAVEPOINT long');
    } finally {
      await db.query('ROLLBACK');
    }
  });
});
