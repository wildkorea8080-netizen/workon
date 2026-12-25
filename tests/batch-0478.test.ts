import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import {
  RETENTION_CHOICES, RETENTION_GRACE_DAYS, nextRetentionPolicy, retentionCutoff, retentionLabel, retentionNotice, retentionStartsAt, validRetentionDays,
} from '@/lib/conversation-retention-spec';
import { purgeExpiredConversations, type RetentionDeps } from '@/lib/conversation-retention';
import { SECURITY_EVENT_LABELS } from '@/lib/security-event-text';
import { API_ROUTES } from '@/lib/api-route-ids';

/**
 * 대화 보관 기간(2026-12-25, 0147 — 3차 묶음 C3). 기관이 켤 때만, 마지막으로 쓴 지 정한 기간이 지난 대화를
 * 5분 실행기가 지운다(메시지·만든 파일·첨부까지 — 직원이 직접 지울 때와 같은 범위). 켜거나 기간을 줄인 뒤 7일은 지우지 않는다.
 * 고정한 대화도 지운다(사용자 결정). 사용 기록·감사 기록은 남는다.
 */

const DAY = 86_400_000;
const NOW = Date.parse('2027-03-01T00:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('규칙', () => {
  it('기간은 정해 둔 다섯 가지만', () => {
    expect([...RETENTION_CHOICES]).toEqual([90, 180, 365, 730, 1095]);
    for (const d of RETENTION_CHOICES) expect(validRetentionDays(d)).toBe(true);
    for (const d of [0, 30, 91, 3650, '90', null, 90.5]) expect(validRetentionDays(d)).toBe(false);
    expect(retentionLabel(90)).toBe('90일');
    expect(retentionLabel(365)).toBe('1년');
    expect(retentionLabel(1095)).toBe('3년');
  });

  it('꺼져 있으면 지울 기준이 없다', () => {
    expect(retentionCutoff({ days: null, since: null }, NOW)).toBeNull();
    expect(retentionCutoff({ days: 90, since: null }, NOW)).toBeNull();
  });

  it('켠 뒤 7일은 지우지 않고, 지나면 지금에서 기간을 뺀 때가 기준이다', () => {
    expect(RETENTION_GRACE_DAYS).toBe(7);
    expect(retentionCutoff({ days: 90, since: iso(NOW - 6 * DAY) }, NOW)).toBeNull();
    expect(retentionCutoff({ days: 90, since: iso(NOW - 7 * DAY - 1) }, NOW)).toBe(iso(NOW - 90 * DAY));
    expect(retentionStartsAt({ days: 90, since: iso(NOW) })).toBe(iso(NOW + 7 * DAY));
    expect(retentionStartsAt({ days: null, since: null })).toBeNull();
    // 읽히지 않는 켠 때는 지우지 않는 쪽으로
    expect(retentionCutoff({ days: 90, since: 'x' }, NOW)).toBeNull();
  });

  it('켜거나 기간을 줄이면 그때부터 다시 7일, 늘리면 켠 때는 그대로, 끄면 둘 다 비운다', () => {
    const now = iso(NOW);
    expect(nextRetentionPolicy({ days: null, since: null }, 180, now)).toEqual({ days: 180, since: now });
    expect(nextRetentionPolicy({ days: 180, since: 'old' }, 90, now)).toEqual({ days: 90, since: now });
    expect(nextRetentionPolicy({ days: 180, since: 'old' }, 365, now)).toEqual({ days: 365, since: 'old' });
    expect(nextRetentionPolicy({ days: 180, since: 'old' }, 180, now)).toEqual({ days: 180, since: 'old' });
    expect(nextRetentionPolicy({ days: 180, since: 'old' }, null, now)).toEqual({ days: null, since: null });
  });

  it('직원 안내 글', () => {
    expect(retentionNotice(180)).toContain('180일');
    expect(retentionNotice(180)).toContain('자동으로 지워집니다');
    expect(retentionNotice(null)).toBeNull();
  });
});

type Conv = { id: string; org: string; updated: number; lastMessage: number | null };
function fake(policies: { organizationId: string; days: number | null; since: string | null }[], convs: Conv[], over: Partial<RetentionDeps> = {}) {
  const deleted: string[] = [];
  const touched: [string, string][] = [];
  const logged: [string, number, number][] = [];
  const deps: RetentionDeps = {
    listPolicies: async () => policies,
    listExpired: async (org, cutoff, limit) => convs
      .filter((c) => c.org === org && !deleted.includes(c.id) && c.updated < Date.parse(cutoff))
      .sort((a, b) => a.updated - b.updated).slice(0, limit).map((c) => c.id),
    lastMessageAt: async (id) => { const c = convs.find((x) => x.id === id)!; return c.lastMessage === null ? null : iso(c.lastMessage); },
    touch: async (id, at) => { touched.push([id, at]); convs.find((x) => x.id === id)!.updated = Date.parse(at); },
    remove: async (id) => { deleted.push(id); return true; },
    record: async (org, count, days) => { logged.push([org, count, days]); },
    now: () => NOW,
    ...over,
  };
  return { deps, deleted, touched, logged };
}
const ON = { organizationId: 'o1', days: 90, since: iso(NOW - 30 * DAY) };

describe('지우기', () => {
  it('기간이 지난 대화만 지우고, 지운 수를 기관마다 한 번 남긴다', async () => {
    const f = fake([ON], [
      { id: 'old', org: 'o1', updated: NOW - 100 * DAY, lastMessage: NOW - 100 * DAY },
      { id: 'new', org: 'o1', updated: NOW - 10 * DAY, lastMessage: NOW - 10 * DAY },
      { id: 'empty', org: 'o1', updated: NOW - 200 * DAY, lastMessage: null },
    ]);
    const r = await purgeExpiredConversations(f.deps);
    expect(f.deleted.sort()).toEqual(['empty', 'old']);
    expect(r).toEqual({ deleted: 2, kept: 0, failed: 0 });
    expect(f.logged).toEqual([['o1', 2, 90]]);
  });

  it('마지막으로 쓴 때 칸이 낡았어도 최근 메시지가 있으면 지우지 않고 그 칸을 맞춘다', async () => {
    const f = fake([ON], [{ id: 'stale', org: 'o1', updated: NOW - 300 * DAY, lastMessage: NOW - 5 * DAY }]);
    const r = await purgeExpiredConversations(f.deps);
    expect(f.deleted).toEqual([]);
    expect(f.touched).toEqual([['stale', iso(NOW - 5 * DAY)]]);
    expect(r).toEqual({ deleted: 0, kept: 1, failed: 0 });
    expect(f.logged).toEqual([]);
  });

  it('꺼진 기관·켠 지 7일이 안 된 기관·다른 기관의 대화는 건드리지 않는다', async () => {
    const f = fake([
      { organizationId: 'off', days: null, since: null },
      { organizationId: 'fresh', days: 90, since: iso(NOW - 2 * DAY) },
      ON,
    ], [
      { id: 'a', org: 'off', updated: NOW - 900 * DAY, lastMessage: NOW - 900 * DAY },
      { id: 'b', org: 'fresh', updated: NOW - 900 * DAY, lastMessage: NOW - 900 * DAY },
      { id: 'c', org: 'other', updated: NOW - 900 * DAY, lastMessage: NOW - 900 * DAY },
    ]);
    await purgeExpiredConversations(f.deps);
    expect(f.deleted).toEqual([]);
  });

  it('한 번에 정해 둔 수까지만 지운다(오래된 것부터)', async () => {
    const convs = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, org: 'o1', updated: NOW - (200 + i) * DAY, lastMessage: NOW - (200 + i) * DAY }));
    const f = fake([ON], convs);
    const r = await purgeExpiredConversations(f.deps, { limit: 3 });
    expect(r?.deleted).toBe(3);
    expect(f.deleted).toEqual(['c7', 'c6', 'c5']);
  });

  it('계속 실패하는 대화가 맨 앞에 있어도 뒤의 대화를 지운다', async () => {
    const convs = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, org: 'o1', updated: NOW - (300 - i) * DAY, lastMessage: NOW - (300 - i) * DAY }));
    const f = fake([ON], convs);
    const deps: RetentionDeps = { ...f.deps, remove: async (id, cutoff) => (['c0', 'c1'].includes(id) ? false : f.deps.remove(id, cutoff)) };
    const r = await purgeExpiredConversations(deps, { limit: 2 });
    expect(f.deleted).toEqual(['c2', 'c3']);
    expect(r).toEqual({ deleted: 2, kept: 0, failed: 2 });
  });

  it('질문을 보내면 대화 준비가 마지막으로 쓴 때를 올린다 — 답을 만드는 동안 지워지지 않게', () => {
    const prepare = readFileSync('src/lib/assistant/prepare.ts', 'utf8');
    expect(prepare).toMatch(/from\('conversations'\)\.update\(\{ updated_at: new Date\(\)\.toISOString\(\) \}\)\.eq\('id', conversationId\)/);
    // 정지·종료한 기관은 건너뛴다
    expect(readFileSync('src/lib/conversation-retention.ts', 'utf8')).toContain('isStoppedOrgStatus(o.status)');
  });

  it('마지막 메시지를 못 읽거나 지우다 실패한 대화는 남기고 나머지를 이어 간다', async () => {
    const convs = [
      { id: 'x', org: 'o1', updated: NOW - 300 * DAY, lastMessage: NOW - 300 * DAY },
      { id: 'y', org: 'o1', updated: NOW - 200 * DAY, lastMessage: NOW - 200 * DAY },
      { id: 'z', org: 'o1', updated: NOW - 150 * DAY, lastMessage: NOW - 150 * DAY },
    ];
    const f = fake([ON], convs);
    const deps: RetentionDeps = {
      ...f.deps,
      lastMessageAt: async (id) => { if (id === 'x') throw new Error('read'); return f.deps.lastMessageAt(id); },
      remove: async (id, cutoff) => (id === 'y' ? false : f.deps.remove(id, cutoff)),
    };
    const r = await purgeExpiredConversations(deps);
    expect(f.deleted).toEqual(['z']);
    expect(r).toEqual({ deleted: 1, kept: 0, failed: 2 });
  });

  it('정책을 못 읽으면 아무것도 지우지 않는다(던지지 않음)', async () => {
    const f = fake([ON], [{ id: 'old', org: 'o1', updated: NOW - 100 * DAY, lastMessage: NOW - 100 * DAY }], { listPolicies: async () => { throw new Error('db'); } });
    expect(await purgeExpiredConversations(f.deps)).toBeNull();
    expect(f.deleted).toEqual([]);
  });
});

describe('연결', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('마이그레이션 0147 — 칸 둘과 짝 CHECK', () => {
    const sql = read('supabase/migrations/0147_conversation_retention.sql');
    expect(sql).toContain('conversation_retention_days');
    expect(sql).toContain('conversation_retention_since');
    expect(sql).toMatch(/IN \(90, 180, 365, 730, 1095\)/);
    expect(sql).toContain('conversation_retention_since IS NOT NULL');
  });

  it('설정은 기관 전체 관리자만 — 대리 접근 막음, 보안 로그 high', () => {
    const route = read('src/app/api/admin/organization/conversation-retention/route.ts');
    expect((route.match(/isAdminSession\(session\)/g) ?? []).length).toBe(2);
    expect(route).toContain('managesWholeOrganization');
    expect(route).toContain('isImpersonating');
    expect(route).toMatch(/'conversation_retention_changed',[\s\S]{0,200}'high'/);
    expect(SECURITY_EVENT_LABELS.conversation_retention_changed).toBeTruthy();
    expect(SECURITY_EVENT_LABELS.conversations_auto_deleted).toBeTruthy();
    expect(API_ROUTES).toContain('admin/organization/conversation-retention');
    expect(API_ROUTES).toContain('my/conversation-retention');
  });

  it('5분 실행기가 부르고, 지우기는 만든 파일·첨부를 저장소에서 먼저 지운다', () => {
    expect(read('src/app/api/cron/app-schedules/route.ts')).toContain('purgeExpiredConversations(retentionDeps())');
    const lib = read('src/lib/conversation-retention.ts');
    const body = lib.slice(lib.indexOf('async remove('));
    expect(body.indexOf('deleteConversationFiles')).toBeGreaterThan(-1);
    expect(body.indexOf('deleteConversationAttachments')).toBeLessThan(body.indexOf(".from('conversations').delete("));
    // 지우는 순간에도 기간 조건을 다시 건다(그 사이 이름을 바꾼 대화는 남는다)
    expect(body).toMatch(/\.lt\('updated_at', cutoff\)/);
  });

  it('직원 화면은 켜져 있을 때 대화 목록에 안내를 보이고, 관리자 화면에 설정 칸이 있다', () => {
    expect(read('src/components/layout/Sidebar.tsx')).toContain('/api/my/conversation-retention');
    expect(read('src/app/admin/organization/page.tsx')).toContain('ConversationRetentionPanel');
    const panel = read('src/components/admin/ConversationRetentionPanel.tsx');
    expect(panel).toContain('되돌릴 수 없습니다');
    expect(panel).not.toMatch(/instanceof Error \? /);
  });
});
