import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';

vi.mock('@/lib/noda', () => ({ nodaFilename: (id: string, name: string) => `${id}__${name}` }));
vi.mock('@/lib/document-reading', () => ({ startReadingFields: () => ({ noda_status: 'reading' }) }));

import { securityDetailParts } from '@/lib/security-event-text';
import { PII_CHECK_SKIPPED_NOTE, PII_KIND_LABEL, piiFindingsText } from '@/lib/pii-scan';
import { ASSIGN_SOURCE_COLUMNS, buildAssignedDocumentRow, type AssignSourceDocument } from '@/lib/document-files';
import type { AgentAccessInfo } from '@/lib/agent-permissions';

/**
 * 2026-12-24 (A1) — 올릴 때 개인정보 차단: 화면 표시와 감사 문구.
 * 글을 읽지 못해 검사하지 못한 문서는 목록에 '개인정보 검사 못 함'으로 보이고, 막은 기록은 감사 화면에 종류·건수로 풀린다.
 */
describe('감사 상세', () => {
  const details = { reason: 'personal_info', where: 'attachment', filename: '명단.xlsx', findings: [{ kind: 'resident_number', count: 2 }, { kind: 'mobile_phone', count: 5 }] };
  it('종류와 건수·자리·파일 이름으로 푼다', () => {
    const line = securityDetailParts(details, () => null).join(' · ');
    expect(line).toContain('개인정보(주민등록번호 꼴 2곳, 휴대전화 번호 5개)');
    expect(line).toContain('대화 첨부');
    expect(line).toContain('명단.xlsx');
  });
  it('자리 이름표 넷', () => {
    const where = (w: string) => securityDetailParts({ ...details, where: w }, () => null).join(' · ');
    expect(where('document')).toContain('문서 올리기');
    expect(where('org_api')).toContain('기관 API');
    expect(where('library')).toContain('자료함');
  });
  it('이상한 값은 버린다 — 모르는 종류·숫자가 아닌 건수', () => {
    const line = securityDetailParts({ reason: 'personal_info', findings: [{ kind: 'x', count: 3 }, { kind: 'card_number', count: '많이' }, { kind: 'card_number', count: 1 }] }, () => null).join(' · ');
    expect(line).toContain('개인정보(카드번호 꼴 1곳)');
    expect(line).not.toContain('많이');
  });
  it('감사 문구의 종류 이름이 검사기의 것과 같다(잎 파일이라 따로 적는다)', () => {
    for (const kind of Object.keys(PII_KIND_LABEL) as (keyof typeof PII_KIND_LABEL)[]) {
      const finding = [{ kind, count: 1 }];
      expect(securityDetailParts({ reason: 'personal_info', findings: finding }, () => null).join(' ')).toContain(`개인정보(${piiFindingsText(finding)})`);
    }
  });
});

describe('문서 목록·화면', () => {
  it('목록이 pii_check를 싣고 두 화면이 표시한다', () => {
    expect(readFileSync('src/app/api/documents/route.ts', 'utf8')).toContain('pii_check:metadata->>pii_check');
    for (const f of ['src/components/admin/DocumentsManager.tsx', 'src/components/agents/DocumentsPanel.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src).toContain('PII_CHECK_SKIPPED_NOTE');
      expect(src).toMatch(/pii_check\s*===\s*'skipped'/);
    }
    expect(PII_CHECK_SKIPPED_NOTE).toBe('개인정보 검사 못 함');
  });
});

describe('다른 비서에 붙이기', () => {
  const src: AssignSourceDocument = { id: 's', department_id: 'd', organization_id: 'o', visibility: 'organization', uploaded_by: 'u', storage_path: 'p', file_name: 'a.pdf', file_type: null, title: 'a' };
  const target = { id: 'ag', tier: 'official', department_id: 'd' } as AgentAccessInfo;
  it('원본의 검사 표시를 이어받는다 — 없으면 빈 metadata', () => {
    expect(ASSIGN_SOURCE_COLUMNS).toContain('pii_check:metadata->>pii_check');
    expect(buildAssignedDocumentRow({ ...src, pii_check: 'skipped' }, target, 'n', new Date(0)).metadata).toEqual({ pii_check: 'skipped' });
    expect(buildAssignedDocumentRow({ ...src, pii_check: 'passed' }, target, 'n', new Date(0)).metadata).toEqual({ pii_check: 'passed' });
    expect(buildAssignedDocumentRow(src, target, 'n', new Date(0)).metadata).toEqual({});
    expect(buildAssignedDocumentRow({ ...src, pii_check: '이상한 값' }, target, 'n', new Date(0)).metadata).toEqual({});
  });
});
