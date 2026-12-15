// 직원 바로 묻기(0143) — 원본·원문 길(열쇠로만·고른 비서의 기관 공개 문서·공통 문서), 미들웨어 통과, 사용량 셈
import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { AgentOriginalDoc, CommonOriginalDoc } from '@/lib/source-original';

const KEY = 'K'.repeat(43);
const ORG = '11111111-1111-4111-8111-111111111111';
const A1 = '22222222-2222-4222-8222-222222222222';
const A2 = '33333333-3333-4333-8333-333333333333';
const DOC = '55555555-5555-4555-8555-555555555555';
const COMMON = '77777777-7777-4777-8777-777777777777';

const state = vi.hoisted(() => ({
  allowedIps: [] as string[],
  agentIds: [] as string[],
  orgThrows: false,
  doc: null as null | object,
  common: null as null | object,
}));

vi.mock('next-auth/jwt', () => ({ getToken: async () => null }));
vi.mock('@/lib/staff-ask/deps', async () => {
  const { staffKeyHash } = await import('@/lib/staff-ask/service');
  return {
    staffAskDeps: () => ({
      loadSettingsByKeyHash: async (h: string) => (h === staffKeyHash('K'.repeat(43)) ? { organization_id: '11111111-1111-4111-8111-111111111111', enabled: true, agent_ids: state.agentIds, daily_cap: 10 } : null),
      loadOrg: async () => {
        if (state.orgThrows) throw new Error('db');
        return { id: '11111111-1111-4111-8111-111111111111', name: '협회', status: 'active', logo_url: null, theme_color: null, type: '협회단체', allowed_ips: state.allowedIps };
      },
      loadAgents: async (ids: string[]) => ids.map((id) => ({
        id, name: '규정', description: null, department_id: 'd', model_id: null, system_prompt: null, organization_id: '11111111-1111-4111-8111-111111111111',
        tier: 'official', visibility: 'organization', is_active: true, is_published: true, deleted_at: null, agent_type: 'chat', app_definition: null, capabilities: { doc_search: {} },
      })),
    }),
  };
});
vi.mock('@/lib/staff-ask/documents', async (orig) => {
  const real = await orig<typeof import('@/lib/staff-ask/documents')>();
  return { ...real, staffDocDeps: () => ({ loadAgentDoc: async () => state.doc, loadCommonDoc: async () => state.common }) };
});
vi.mock('@/lib/source-original', async (orig) => {
  const real = await orig<typeof import('@/lib/source-original')>();
  return { ...real, signOriginal: async () => 'https://store.test/signed?token=x', readOriginalText: async () => ({ ok: true, text: '본문', truncated: false }) };
});

const agentDoc = (over: Partial<AgentOriginalDoc> = {}): AgentOriginalDoc => ({
  id: DOC, agent_id: A1, organization_id: ORG, department_id: 'd', visibility: 'organization', storage_path: 'documents/x.pdf', file_name: '복무규정.pdf', file_type: 'application/pdf', noda_status: 'ready', ...over,
});
const commonDoc = (over: Partial<CommonOriginalDoc> = {}): CommonOriginalDoc => ({ id: COMMON, org_type: '협회단체', storage_path: 'common/x.hwpx', file_name: '지침.hwpx', file_type: null, noda_status: 'ready', ...over });

async function getOriginal(id: string, { key = KEY, ip = '203.0.113.5', query = '' } = {}) {
  const { GET } = await import('@/app/api/staff/documents/[id]/original/route');
  const req = new NextRequest(`https://workon.test/api/staff/documents/${id}/original${query}`, { headers: { 'x-staff-key': key, 'x-forwarded-for': ip } });
  return GET(req, { params: { id } });
}

function reset() {
  state.allowedIps = []; state.agentIds = [A1]; state.orgThrows = false; state.doc = agentDoc(); state.common = commonDoc();
}

describe('원본 열기 — 열쇠로만', () => {
  it('고른 비서의 문서 → 서명 주소(PDF는 그 쪽), 저장소 경로 없음', async () => {
    reset();
    const res = await getOriginal(DOC, { query: '?page=12' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.url.startsWith('https://store.test/signed?token=x')).toBe(true);
    expect(body.data.url.endsWith('#page=12')).toBe(true);
    expect(JSON.stringify(body)).not.toContain('documents/x.pdf');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
  });
  it('바뀐(모르는) 열쇠 → 401, 열쇠 없음 → 401', async () => {
    reset();
    expect((await getOriginal(DOC, { key: 'Z'.repeat(43) })).status).toBe(401);
    expect((await getOriginal(DOC, { key: '' })).status).toBe(401);
  });
  it('목록에서 뺀 비서의 문서 → 404', async () => {
    reset();
    state.agentIds = [A2];
    expect((await getOriginal(DOC)).status).toBe(404);
  });
  it('부서 공개 문서·지우는 중·다른 기관 문서 → 404', async () => {
    for (const over of [{ visibility: 'department' }, { noda_status: 'deleting' }, { organization_id: '99999999-9999-4999-8999-999999999999' }]) {
      reset();
      state.doc = agentDoc(over);
      expect((await getOriginal(DOC)).status, JSON.stringify(over)).toBe(404);
    }
  });
  it('공통 문서 — 같은 기관 유형만', async () => {
    reset();
    expect((await getOriginal(COMMON, { query: '?common=1' })).status).toBe(200);
    state.common = commonDoc({ org_type: '지방자치단체' });
    expect((await getOriginal(COMMON, { query: '?common=1' })).status).toBe(404);
  });
  it('접속 허용 IP 밖 → 403, 기관을 못 읽으면 503', async () => {
    reset();
    state.allowedIps = ['10.0.0.0/8'];
    expect((await getOriginal(DOC, { ip: '203.0.113.5' })).status).toBe(403);
    expect((await getOriginal(DOC, { ip: '10.2.3.4' })).status).toBe(200);
    reset();
    state.orgThrows = true;
    expect((await getOriginal(DOC)).status).toBe(503);
  });
  it('원문에서 보기도 같은 판정', async () => {
    reset();
    const { GET } = await import('@/app/api/staff/documents/[id]/text/route');
    const ok = await GET(new NextRequest(`https://workon.test/api/staff/documents/${DOC}/text`, { headers: { 'x-staff-key': KEY } }), { params: { id: DOC } });
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.text).toBe('본문');
    state.agentIds = [A2];
    const no = await GET(new NextRequest(`https://workon.test/api/staff/documents/${DOC}/text`, { headers: { 'x-staff-key': KEY } }), { params: { id: DOC } });
    expect(no.status).toBe(404);
  });
});

describe('열쇠는 주소에 싣지 않는다', () => {
  it('직원 창 라우트는 머리글로만 열쇠를 읽는다', () => {
    for (const f of ['src/app/api/staff/route.ts', 'src/app/api/staff/documents/[id]/original/route.ts', 'src/app/api/staff/documents/[id]/text/route.ts', 'src/lib/staff-ask/http.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/searchParams\.get\(['"]k(ey)?['"]\)/);
    }
    expect(readFileSync('src/lib/staff-ask/http.ts', 'utf8')).toContain('request.headers.get(STAFF_KEY_HEADER)');
  });
});

describe('미들웨어', () => {
  it('/api/staff는 로그인 없이 라우트로, /staff 화면은 Referer를 싣지 않게', async () => {
    const { middleware } = await import('@/middleware');
    const api = await middleware(new NextRequest('https://workon.test/api/staff'));
    expect(api.status).toBe(200);
    expect(api.headers.get('location')).toBeNull();
    const page = await middleware(new NextRequest('https://workon.test/staff'));
    expect(page.headers.get('location')).toBeNull();
    expect(page.headers.get('referrer-policy')).toBe('no-referrer');
  });
});

describe('사용량 셈', () => {
  it('기관 월 토큰 JS 셈이 staff_ask를 센다', () => {
    expect(readFileSync('src/lib/org-chat-tokens.ts', 'utf8')).toContain("['chat_message', 'public_ask', 'staff_ask']");
  });
  it('활동 이름표 세 곳', () => {
    for (const f of ['src/app/api/admin/audit-logs/route.ts', 'src/components/admin/StatsDashboard.tsx', 'src/lib/usage-summary.ts']) {
      expect(readFileSync(f, 'utf8'), f).toContain("staff_ask: '직원 바로 묻기(AI)'");
    }
  });
});
