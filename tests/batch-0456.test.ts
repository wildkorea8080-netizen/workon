// 부서 제한 문서를 그 부서 밖 사람의 근거로 쓰지 않기(2026-12-15).
// 업로드 화면은 '내 부서로 제한 — 내 부서와 하위 부서만 참고합니다'라 약속하는데, 문서 찾기는 공개 범위를 보지 않아
// 그 비서를 쓰는 누구에게나 근거로 썼다 — 로그인 없는 직원 바로 묻기 창에서는 링크를 가진 누구나 그 내용을 답으로 받았다.
import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { createDocSearch, hiddenDocumentIds, prepareLikeChat, type AgentDocument, type DocSearchDeps } from '@/lib/capabilities/doc-search';
import type { TurnContext } from '@/lib/capabilities/types';
import type { NodaContextResult } from '@/lib/noda';
import { withoutHiddenRows } from '@/lib/capabilities/agent-data-files';

const OPEN = '11111111-2222-4333-8444-555555555555';
const HR = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const AGENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const HR_DEPT = 'd0000000-0000-4000-8000-000000000001';

const docs: AgentDocument[] = [
  { id: OPEN, title: '복무 규정', file_name: '복무.hwp', noda_status: 'ready', visibility: 'organization', department_id: 'x' },
  { id: HR, title: '인사 평정 지침', file_name: '평정.hwp', noda_status: 'ready', visibility: 'department', department_id: HR_DEPT },
];

const context = (): NodaContextResult => ({
  context: `[1] ${OPEN}__복무.hwp p.3\n연차는 15일\n\n[2] ${HR}__평정.hwp p.1\n평정 가중치 비밀 70%`,
  sources: [
    { n: 1, chunk_id: 'c1', doc_id: 'd1', filename: `${OPEN}__복무.hwp`, similarity: 0.9 },
    { n: 2, chunk_id: 'c2', doc_id: 'd2', filename: `${HR}__평정.hwp`, similarity: 0.88 },
  ],
  dropped: 0,
});

function deps(visible: DocSearchDeps['visibleDepartmentsOf']) {
  const log = vi.fn(async () => {});
  const d: DocSearchDeps = {
    documentsOf: async () => docs,
    visibleDepartmentsOf: visible,
    fetchContext: async () => context(),
    findDocuments: async () => [],
    deleteOrphan: async () => {},
    orgTypeOf: async () => null,
    commonDocumentsOf: async () => [],
    fetchCommonContext: async () => ({ context: '', sources: [], dropped: 0 }),
    findCommonDocuments: async () => [],
    deleteCommonOrphan: async () => {},
    log,
  };
  return { d, log };
}

async function turn(d: DocSearchDeps, departmentId: string) {
  const cap = createDocSearch(d);
  const pre = await cap.preflight!({ organizationId: 'org', agentId: AGENT, message: '평정', skipDocuments: false });
  if (!pre.ok) throw new Error('거절됨');
  const ctx = { organizationId: 'org', departmentId, userId: 'u', agentId: AGENT, agentVersion: 1, conversationId: 'c', attachments: [],
    capabilities: { doc_search: {} }, message: '평정', preflight: { doc_search: pre.carry }, skipDocuments: false } as TurnContext;
  return cap.prepare!(ctx);
}

describe('부서 제한 문서', () => {
  it('그 부서(또는 하위 부서) 사람에게는 근거로 쓴다', async () => {
    const { d } = deps(async () => [HR_DEPT, 'root']);
    const out = await turn(d, 'hr-sub');
    expect(out.chunks!.map((c) => c.documentId)).toEqual([OPEN, HR]);
    expect(out.systemAddendum).toContain('평정 가중치');
  });
  it('부서 밖 사람에게는 근거에서 빼고 글도 모델에게 보내지 않는다(번호는 그대로)', async () => {
    const { d } = deps(async () => ['other', 'root']);
    const out = await turn(d, 'other');
    expect(out.chunks!.map((c) => [c.documentId, c.n])).toEqual([[OPEN, 1]]);
    expect(out.systemAddendum).toContain('연차는 15일');
    expect(out.systemAddendum).not.toContain('평정 가중치');
  });
  it('부서가 없으면(직원 바로 묻기·시민 상담) 부서 계통을 읽지 않고 부서 제한 문서를 모두 뺀다', async () => {
    const visible = vi.fn(async () => [HR_DEPT]);
    const { d } = deps(visible);
    const out = await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '평정' }, d);
    expect(visible).not.toHaveBeenCalled();
    expect(out!.chunks.map((c) => c.documentId)).toEqual([OPEN]);
    expect(out!.systemAddendum).not.toContain('평정 가중치');
  });
  it('부서 계통을 못 읽으면 닫는다(빼고 운영 기록)', async () => {
    const { d, log } = deps(async () => { throw Object.assign(new Error('db'), { code: '57014' }); });
    const out = await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '평정', viewerDepartmentId: HR_DEPT }, d);
    expect(out!.chunks.map((c) => c.documentId)).toEqual([OPEN]);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ level: 'warning', message: expect.stringContaining('부서 제한 문서') }));
  });
  it('부서 제한 문서가 없으면 부서를 읽지 않는다', async () => {
    const visible = vi.fn(async () => []);
    const ids = await hiddenDocumentIds({ ...deps(visible).d, visibleDepartmentsOf: visible }, { departmentId: 'x', organizationId: 'org' }, [docs[0]]);
    expect(ids.size).toBe(0);
    expect(visible).not.toHaveBeenCalled();
  });
});

describe('부르는 곳', () => {
  it('문서 행에서 공개 범위·부서를 읽는다', () => {
    const src = readFileSync('src/lib/capabilities/doc-search.ts', 'utf8');
    expect(src).toContain("storage_path, visibility, department_id'");
  });
  it('로그인한 사람의 길은 그 사람 부서를 넘기고, 직원 바로 묻기·시민 상담은 넘기지 않는다', () => {
    expect(readFileSync('src/lib/assistant/stream.ts', 'utf8')).toContain('viewerDepartmentId: turn.ctx.departmentId');
    expect(readFileSync('src/app/api/rag-test/route.ts', 'utf8')).toContain('viewerDepartmentId: actor.departmentId');
    expect(readFileSync('src/app/api/admin/rag-eval/route.ts', 'utf8')).toContain('viewerDepartmentId: actor.departmentId');
    expect(readFileSync('src/app/api/messages/[id]/revise/route.ts', 'utf8')).toContain('reviseDeps(actor.organizationId, actor.departmentId)');
    expect(readFileSync('src/lib/staff-ask/deps.ts', 'utf8')).not.toContain('viewerDepartmentId');
    expect(readFileSync('src/lib/public-ask/deps.ts', 'utf8')).not.toContain('viewerDepartmentId');
  });
});

describe('비서 데이터 파일(표 계산)도 같은 규칙', () => {
  const rows = [
    { id: 'a', visibility: 'organization', department_id: 'x' },
    { id: 'b', visibility: 'department', department_id: HR_DEPT },
  ];
  it('그 부서 계통이면 남기고, 밖이면 뺀다', async () => {
    expect((await withoutHiddenRows(rows, 'hr-sub', async () => [HR_DEPT.toUpperCase()])).map((r) => r.id)).toEqual(['a', 'b']);
    expect((await withoutHiddenRows(rows, 'other', async () => ['other'])).map((r) => r.id)).toEqual(['a']);
  });
  it('부서가 없거나 계통을 못 읽으면 닫는다, 부서 제한 문서가 없으면 부서를 읽지 않는다', async () => {
    const visible = vi.fn(async () => [HR_DEPT]);
    expect((await withoutHiddenRows(rows, '', visible)).map((r) => r.id)).toEqual(['a']);
    expect(visible).not.toHaveBeenCalled();
    expect((await withoutHiddenRows(rows, 'hr', async () => { throw new Error('db'); })).map((r) => r.id)).toEqual(['a']);
    await withoutHiddenRows([rows[0]], 'hr', visible);
    expect(visible).not.toHaveBeenCalled();
  });
  it('표 계산·앱 데이터 표 조회가 묻는 사람의 부서를 넘긴다', () => {
    const files = readFileSync('src/lib/capabilities/agent-data-files.ts', 'utf8');
    expect(files).toContain("created_at, visibility, department_id')");
    expect(files).not.toContain('문서별 공개 범위로 따로 거르지 않음');
    expect(readFileSync('src/lib/capabilities/table-merge.ts', 'utf8')).toContain('listDataFiles(ctx.organizationId, ctx.agentId, ctx.departmentId)');
    expect(readFileSync('src/lib/apps/app-data-lookup.ts', 'utf8')).toContain("args.ctx.departmentId ?? ''");
  });
});

describe('읽는 중·실패 상태의 부서 제한 문서', () => {
  it('근거 목록에서 빠진 조각이어도 그 글을 모델에게 보내지 않는다', async () => {
    const readingDocs: AgentDocument[] = [docs[0], { ...docs[1], noda_status: 'failed' }];
    const { d } = deps(async () => ['other']);
    const out = await prepareLikeChat({ agentId: AGENT, organizationId: 'org', query: '평정' }, { ...d, documentsOf: async () => readingDocs });
    expect(out!.chunks.map((c) => c.documentId)).toEqual([OPEN]);
    expect(out!.systemAddendum).toContain('연차는 15일');
    expect(out!.systemAddendum).not.toContain('평정 가중치');
  });
});
