import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/config', () => ({ SUPABASE_DOCUMENTS_BUCKET: 'documents' }));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn() }));
vi.mock('@/lib/noda', () => ({ nodaFilename: (id: string, name: string) => `${id}__${name}`, nodaTenant: (id: string) => `workon-a${id}`, noda: {} }));
vi.mock('@/lib/document-reading', () => ({ startReadingFields: (now: Date) => ({ noda_status: 'reading', noda_read_started_at: now.toISOString() }) }));
const logged: unknown[][] = [];
vi.mock('@/lib/security-log', () => ({ logSecurityEvent: async (...args: unknown[]) => { logged.push(args); } }));

import { piiVerdictOf, piiVerdictOfText, checkOriginalForPii, logPiiBlock, PII_CHECK_UNAVAILABLE_MESSAGE } from '@/lib/pii-upload-check';
import { buildNewDocumentRows } from '@/lib/document-upload';
import type { AgentAccessInfo } from '@/lib/agent-permissions';

/**
 * 올릴 때 개인정보 차단(2026-12-24, A1) — 문서 올리기 확인·기관 API 문서 등록.
 * 원본을 글로 읽어 검사하고, 걸리면 행을 만들지 않고 원본을 지운다. 저장소 장애로 검사하지 못하면 올리지 않는다(503).
 */
describe('piiVerdictOf', () => {
  it('걸리면 blocked — 문구에 값이 없다', () => {
    const v = piiVerdictOf({ ok: true, text: '홍길동 900101-1234567' });
    expect(v.verdict).toBe('blocked');
    if (v.verdict === 'blocked') {
      expect(v.findings).toEqual([{ kind: 'resident_number', count: 1 }]);
      expect(v.message).toBe('주민등록번호 꼴 1곳이 있어 올리지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.');
    }
  });
  it('깨끗하면 passed', () => expect(piiVerdictOf({ ok: true, text: '제1조(목적)' })).toEqual({ verdict: 'passed' }));
  it('읽을 수 없는 파일·너무 큰 파일은 skipped', () => {
    expect(piiVerdictOf({ ok: false, status: 422 })).toEqual({ verdict: 'skipped' });
    expect(piiVerdictOf({ ok: false, status: 413 })).toEqual({ verdict: 'skipped' });
  });
  it('그 밖의 실패는 unavailable', () => {
    for (const status of [500, 503, 404]) expect(piiVerdictOf({ ok: false, status })).toEqual({ verdict: 'unavailable' });
  });
  it('글이 없으면 skipped, 있으면 검사', () => {
    expect(piiVerdictOfText(null, '담지 않았습니다')).toEqual({ verdict: 'skipped' });
    expect(piiVerdictOfText('제1조', '담지 않았습니다')).toEqual({ verdict: 'passed' });
    const v = piiVerdictOfText('4111 1111 1111 1111', '담지 않았습니다');
    expect(v.verdict).toBe('blocked');
    if (v.verdict === 'blocked') expect(v.message).toBe('카드번호 꼴 1곳이 있어 담지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.');
  });
});

describe('checkOriginalForPii', () => {
  it('읽개가 던져도 unavailable', async () => {
    expect(await checkOriginalForPii('p', 'a.hwpx', async () => { throw new Error('x'); })).toEqual({ verdict: 'unavailable' });
  });
  it('읽은 글로 판정', async () => {
    const v = await checkOriginalForPii('p', 'a.txt', async () => ({ ok: true, text: '010-1111-2222 010-3333-4444 010-5555-6666', truncated: false }));
    expect(v.verdict).toBe('blocked');
  });
  it('스캔 PDF(422)는 skipped, 저장소 장애(503)는 unavailable', async () => {
    expect(await checkOriginalForPii('p', 'a.pdf', async () => ({ ok: false, status: 422, message: 'x' }))).toEqual({ verdict: 'skipped' });
    expect(await checkOriginalForPii('p', 'a.pdf', async () => ({ ok: false, status: 503, message: 'x' }))).toEqual({ verdict: 'unavailable' });
  });
});

describe('logPiiBlock', () => {
  it('종류·건수·자리만 남긴다', async () => {
    logged.length = 0;
    await logPiiBlock({ departmentId: 'D', userId: 'U', where: 'document', fileName: '명단.xlsx', findings: [{ kind: 'resident_number', count: 2 }], extra: { via: 'org_api' } });
    expect(logged).toEqual([['D', 'U', 'file_upload_blocked', { reason: 'personal_info', where: 'document', filename: '명단.xlsx', findings: [{ kind: 'resident_number', count: 2 }], via: 'org_api' }, 'high']]);
  });
});

describe('buildNewDocumentRows의 pii_check', () => {
  const target: AgentAccessInfo = { id: 'a1', tier: 'official', department_id: 'PLAN', organization_id: 'ORG', created_by: 'u', visibility: 'organization', deleted_at: null } as AgentAccessInfo;
  const base = {
    ids: ['11111111-1111-4111-8111-111111111111'], agentIds: ['a1'], targets: new Map([['a1', target]]), departmentId: 'PLAN', userId: 'u',
    storagePath: 'p', fileName: 'a.txt', fileType: null, title: 'a', visibility: 'organization' as const, now: new Date(0),
  };
  it('주면 metadata에, 안 주면 빈 객체', () => {
    expect(buildNewDocumentRows({ ...base, piiCheck: 'skipped' })[0].metadata).toEqual({ pii_check: 'skipped' });
    expect(buildNewDocumentRows({ ...base, piiCheck: 'passed' })[0].metadata).toEqual({ pii_check: 'passed' });
    expect(buildNewDocumentRows(base)[0].metadata).toEqual({});
  });
});

describe('두 곳에 걸려 있다(소스)', () => {
  const confirm = readFileSync('src/app/api/documents/confirm/route.ts', 'utf8');
  const orgApi = readFileSync('src/lib/org-api/document-write.ts', 'utf8');
  it('문서 확인: 검사가 확장자 검사 뒤·대상 비서 검사 앞', () => {
    const at = confirm.indexOf('checkOriginalForPii(');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(confirm.indexOf('checkUploadTargets('));
    expect(at).toBeGreaterThan(confirm.indexOf('file.ext !== parsed.ext'));
    expect(confirm).toContain('PII_CHECK_UNAVAILABLE_MESSAGE');
    expect(confirm).toMatch(/await logPiiBlock\(/);
    expect(confirm).toMatch(/piiCheck:/);
    expect(confirm).toMatch(/export const maxDuration = 300/);
  });
  it('문서 확인: 막을 때 원본을 지우고 422, 검사 못 하면 원본을 두고 503', () => {
    const block = confirm.slice(confirm.indexOf('checkOriginalForPii('), confirm.indexOf('checkUploadTargets('));
    expect(block).toMatch(/blocked[\s\S]*discardObject\(storagePath\)[\s\S]*422/);
    const unavailable = block.slice(block.indexOf("'unavailable'"));
    expect(unavailable).toMatch(/503/);
    expect(unavailable.slice(0, unavailable.indexOf('503'))).not.toContain('discardObject');
  });
  it('기관 API: 검사가 확장자 검사 뒤·creatorActor 앞이고 code가 실린다', () => {
    const at = orgApi.indexOf('checkOriginalForPii(');
    expect(at).toBeGreaterThan(orgApi.indexOf('file.ext !== parsed.ext'));
    // 등록 함수의 것(주소 발급 함수에도 같은 줄이 앞에 있다)
    expect(at).toBeLessThan(orgApi.lastIndexOf('const actor = await creatorActor(ctx)'));
    expect(orgApi).toContain("code: 'personal_info'");
    expect(orgApi).toMatch(/await logPiiBlock\(/);
    expect(orgApi).toMatch(/piiCheck:/);
  });
  it('문구', () => expect(PII_CHECK_UNAVAILABLE_MESSAGE).toBe('개인정보 검사를 지금 하지 못했습니다. 잠시 뒤 다시 올려 주세요.'));
});

// 전체 검토(2026-12-24) — 10MB 넘는 원본은 읽지 않는다(첨부 읽개는 10MB까지만 써 봤고, 메모리 초과는 잡을 수 없어 그 파일을 영영 못 올리게 된다)
describe('큰 원본', () => {
  it('10MB를 넘으면 읽지 않고 skipped', async () => {
    let called = 0;
    const read = async () => { called++; return { ok: true as const, text: '900101-1234567', truncated: false }; };
    expect(await checkOriginalForPii('p', 'a.pdf', read, 10 * 1024 * 1024 + 1)).toEqual({ verdict: 'skipped' });
    expect(called).toBe(0);
    expect((await checkOriginalForPii('p', 'a.pdf', read, 10 * 1024 * 1024)).verdict).toBe('blocked');
  });
  it('두 곳이 크기를 넘긴다', () => {
    expect(readFileSync('src/app/api/documents/confirm/route.ts', 'utf8')).toMatch(/checkOriginalForPii\(storagePath, fileName, undefined, size\)/);
    expect(readFileSync('src/lib/org-api/document-write.ts', 'utf8')).toMatch(/checkOriginalForPii\(input\.path, input\.fileName, undefined, size\)/);
  });
});
