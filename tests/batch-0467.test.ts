import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';

/**
 * 2026-12-24 (A1) — 올릴 때 개인정보 차단: 자료함 담기.
 * 담을 때 이미 읽는 글로 검사해, 걸리면 사본을 지우고 행을 넣지 않는다(422). 글을 읽지 못했으면 지금처럼 담는다.
 * 대화 첨부 쪽 시험은 그 저장소 흉내가 있는 `attachments-store.test.ts`에 있다.
 */

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));
vi.mock('@/lib/config', () => ({ SUPABASE_DOCUMENTS_BUCKET: 'documents' }));
const securityLogged: unknown[][] = [];
vi.mock('@/lib/security-log', () => ({ logSecurityEvent: (...args: unknown[]) => { securityLogged.push(args); return Promise.resolve(true); } }));

import { saveToLibrary, type LibraryIo } from '@/lib/my-library';

const ORG = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';
const ID = '44444444-4444-4444-8444-444444444444';
const actor = { userId: USER, organizationId: ORG, departmentId: 'dept-1', isAdmin: false };

function fakeIo(content: string | null) {
  const calls: Record<string, unknown[][]> = {};
  const rec = <A extends unknown[], R>(name: string, fn: (...a: A) => R) => (...a: A) => { (calls[name] ??= []).push(a); return fn(...a); };
  const io = {
    findSource: rec('findSource', async () => ({ storage_path: 'chat-uploads/o/u/x.xlsx', file_name: '직원 명단.xlsx', size_bytes: 1200 })),
    folderValues: rec('folderValues', async () => ['']),
    copyObject: rec('copyObject', async () => 'ok' as const),
    removeObject: rec('removeObject', async () => 'ok' as const),
    readContent: rec('readContent', async () => content),
    insert: rec('insert', async (row: Record<string, unknown>) => ({ ...row, created_at: '2026-12-24T02:00:00Z' })),
  } as unknown as LibraryIo;
  return { io, calls };
}

beforeEach(() => { securityLogged.length = 0; });

describe('자료함 담기의 개인정보 검사', () => {
  it('개인정보가 든 글이면 담지 않고 422 — 사본을 지우고 행을 넣지 않는다', async () => {
    const { io, calls } = fakeIo('결제 카드 4111 1111 1111 1111');
    const out = await saveToLibrary(actor, { kind: 'attachment', id: ID }, io);
    expect(out).toEqual({ ok: false, status: 422, message: '카드번호 꼴 1곳이 있어 담지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.' });
    expect(calls.insert).toBeUndefined();
    expect(calls.removeObject).toHaveLength(1);
    expect(calls.removeObject[0][0]).toBe((calls.copyObject[0] as unknown[])[1]);
  });
  it('보안 로그에 자리·종류·건수만', async () => {
    const { io } = fakeIo('900101-1234567');
    await saveToLibrary(actor, { kind: 'generated', id: ID }, io);
    expect(securityLogged).toEqual([['dept-1', USER, 'file_upload_blocked', { reason: 'personal_info', where: 'library', filename: '직원 명단.xlsx', findings: [{ kind: 'resident_number', count: 1 }] }, 'high']]);
    expect(JSON.stringify(securityLogged)).not.toContain('900101');
  });
  it('글을 읽지 못했으면(null) 지금처럼 담는다', async () => {
    const { io, calls } = fakeIo(null);
    expect((await saveToLibrary(actor, { kind: 'attachment', id: ID }, io)).ok).toBe(true);
    expect(calls.insert).toHaveLength(1);
  });
  it('깨끗한 글이면 지금처럼 담는다', async () => {
    const { io, calls } = fakeIo('제1조(목적) 담당 010-1111-2222');
    expect((await saveToLibrary(actor, { kind: 'attachment', id: ID }, io)).ok).toBe(true);
    expect(calls.removeObject).toBeUndefined();
    expect(securityLogged).toEqual([]);
  });
});

describe('걸린 자리(소스)', () => {
  it('첨부 확인: 읽은 글을 검사한 뒤에야 읽은 내용을 저장소에 올린다', () => {
    const src = readFileSync('src/lib/attachments/store.ts', 'utf8');
    const read = src.indexOf('await readAttachment(bytes, row.file_name)');
    const check = src.indexOf('piiVerdictOfText(extract.text', read);
    const upload = src.indexOf('bucket().upload(', read);
    expect(check).toBeGreaterThan(read);
    expect(check).toBeLessThan(upload);
  });
});
