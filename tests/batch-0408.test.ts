import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { presetsForOrganizationType } from '@/lib/agent-presets';
import {
  AGENT_LIMIT_CODE, AGENT_UNKNOWN_CODE, agentSeatUsage, checkAgentSeats, countedAgents, type AgentSeatDeps,
} from '@/lib/agent-seats';

/**
 * 기관의 비서 수 상한(2026-12-09) — `max_agents`를 보이기만 하고 막지 않았다. 기본 비서·앱 세트는 세지 않는다(사용자 결정).
 */
function fakeDeps(o: { maxAgents?: unknown; type?: string | null; shared?: number; presetNamed?: number; fail?: 'org' | 'count'; missing?: boolean } = {}) {
  const seen: { names?: string[] } = {};
  const deps: AgentSeatDeps = {
    async organization() {
      if (o.fail === 'org') throw new Error('x');
      return o.missing ? null : { maxAgents: 'maxAgents' in o ? o.maxAgents : 10, type: o.type ?? null };
    },
    async sharedAgents() {
      if (o.fail === 'count') throw new Error('x');
      return o.shared ?? 0;
    },
    async officialNamed(_org, names) {
      seen.names = names;
      return o.presetNamed ?? 0;
    },
  };
  return { deps, seen };
}

describe('비서 수 상한 판정', () => {
  it('기본 세트(그 기관 유형의 이름)를 빼고 센다', async () => {
    const { deps, seen } = fakeDeps({ shared: 30, presetNamed: 23, type: '지방공기업' });
    expect(await countedAgents('o', '지방공기업', deps)).toBe(7);
    const expected = new Set(presetsForOrganizationType('지방공기업').map((p) => p.name));
    expect(new Set(seen.names)).toEqual(expected);
    expect(seen.names!.length).toBe(expected.size);
  });

  it('기본 세트만 23개인 기관(상한 10)도 새 비서를 만들 수 있고, 세는 비서가 상한에 닿으면 403', async () => {
    expect(await checkAgentSeats('o', fakeDeps({ maxAgents: 10, shared: 23, presetNamed: 23 }).deps)).toEqual({ ok: true, used: 0, limit: 10 });
    expect(await checkAgentSeats('o', fakeDeps({ maxAgents: 10, shared: 32, presetNamed: 23 }).deps)).toEqual({ ok: true, used: 9, limit: 10 });
    expect(await checkAgentSeats('o', fakeDeps({ maxAgents: 10, shared: 33, presetNamed: 23 }).deps)).toMatchObject({ ok: false, status: 403, code: AGENT_LIMIT_CODE, used: 10, limit: 10 });
  });

  it('상한 없음·0·무제한이면 세지 않고 통과', async () => {
    for (const maxAgents of [null, 0, 999_999]) {
      expect(await checkAgentSeats('o', fakeDeps({ maxAgents, shared: 1000 }).deps)).toEqual({ ok: true, used: 0, limit: null });
    }
  });

  it('못 읽으면 503 — 늘리지 않는다', async () => {
    expect(await checkAgentSeats('o', fakeDeps({ fail: 'org' }).deps)).toMatchObject({ ok: false, status: 503, code: AGENT_UNKNOWN_CODE });
    expect(await checkAgentSeats('o', fakeDeps({ fail: 'count' }).deps)).toMatchObject({ ok: false, status: 503 });
    expect(await checkAgentSeats('o', fakeDeps({ missing: true }).deps)).toMatchObject({ ok: false, status: 503 });
    expect(await checkAgentSeats(null, fakeDeps().deps)).toMatchObject({ ok: false, status: 503 });
    expect(await agentSeatUsage('o', fakeDeps({ fail: 'count' }).deps)).toBeNull();
    expect(await agentSeatUsage('o', fakeDeps({ maxAgents: 10, shared: 25, presetNamed: 23 }).deps)).toEqual({ used: 2, limit: 10 });
  });
});

describe('비서를 늘리는 길마다 상한을 본다', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('공식 비서 만들기는 넣기 전에', () => {
    const s = read('src/app/api/agents/route.ts');
    expect(s.indexOf('checkAgentSeats(actor.organizationId)')).toBeGreaterThan(0);
    expect(s.indexOf('checkAgentSeats(actor.organizationId)')).toBeLessThan(s.indexOf(".from('agents')\n      .insert("));
  });
  it('부서 비서 만들기만(나만의 비서는 세지 않음)', () => {
    const s = read('src/app/api/agents/personal/route.ts');
    expect(s).toMatch(/if \(tier === 'department'\) \{\r?\n\s+const seats = await checkAgentSeats\(actor\.organizationId\);/);
  });
  it('부서 비서로 올리기·나만의 비서 공식 승인은 단계를 바꾸기 전에', () => {
    const promote = read('src/app/api/agents/[id]/promote/route.ts');
    expect(promote.indexOf('checkAgentSeats(actor.organizationId)')).toBeLessThan(promote.indexOf('changeAgentTier({'));
    const approve = read('src/app/api/admin/agents/[id]/approve/route.ts');
    expect(approve).toMatch(/if \(agent\.tier === 'personal'\) \{\r?\n\s+const seats = await checkAgentSeats/);
    expect(approve.indexOf('checkAgentSeats')).toBeLessThan(approve.indexOf('changeAgentTier({'));
  });
  it('기본 세트 설치는 막지 않는다', () => {
    expect(read('src/lib/install-presets.ts')).not.toContain('checkAgentSeats');
    expect(read('src/lib/preset-install-admin.ts')).not.toContain('checkAgentSeats');
  });
});
