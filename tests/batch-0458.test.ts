// 공개 규정 가져오기(2026-12-16) — 법제처 응답 다듬기·상태·넣기(가짜 의존).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import {
  appendixNo, cleanOrgName, cleanRuleTitle, fileExtension, lawDate, lawFileUrl, orgNameKey, parseRuleList, renderRuleFile,
  ruleStatus, safeFileName, sourceOf,
} from '@/lib/public-rules/spec';
import { importRules, parseSeqs, withStates, type ImportDeps, type ImportedDoc } from '@/lib/public-rules/import';
import { dispositionFileName } from '@/lib/public-rules/law-client';
import { checkUploadFile } from '@/lib/document-upload';
import { API_ROUTES } from '@/lib/api-route-ids';
import { SECURITY_EVENT_LABELS } from '@/lib/security-event-text';
import type { AgentAccessInfo } from '@/lib/agent-permissions';

const listPayload = {
  AdmRulSearch: {
    totalCnt: '4',
    admrul: [
      { 현행연혁구분: '현행', 행정규칙명: '(가상공단) <strong class="tbl_tx_type">여비</strong>규정', 소관부처명: '가상공단', 행정규칙일련번호: '200', 행정규칙ID: '10', 시행일자: '20250630', 발령일자: '20250630' },
      { 현행연혁구분: '현행', 행정규칙명: '(가상공단) 여비규정', 소관부처명: '가상공단', 행정규칙일련번호: '150', 행정규칙ID: '10', 시행일자: '20240101', 발령일자: '20240101' },
      { 현행연혁구분: '현행', 행정규칙명: '(다른공단) 가상공단 파견 규정', 소관부처명: '다른공단', 행정규칙일련번호: '300', 행정규칙ID: '20', 시행일자: '20250101' },
      { 현행연혁구분: '연혁', 행정규칙명: '(가상공단) 옛 규정', 소관부처명: '가상공단', 행정규칙일련번호: '50', 행정규칙ID: '30', 시행일자: '20200101' },
      { 현행연혁구분: '현행', 행정규칙명: '(폐지)가상공단 경조비 내규', 소관부처명: '가상공단', 행정규칙일련번호: '60', 행정규칙ID: '40', 시행일자: '20150101' },
    ],
  },
};

const bodyPayload = {
  AdmRulService: {
    행정규칙기본정보: {
      행정규칙명: '(가상공단) 여비규정', 소관부처명: '가상공단', 행정규칙일련번호: '200', 행정규칙ID: '10', 시행일자: '20250630', 발령일자: '20250630',
      발령번호: '12', 제개정구분명: '일부개정', 담당자명: '홍길동', 전화번호: '02-123-4567',
    },
    조문내용: ['제1조(목적) 이 규정은 여비를 정한다.', '제2조(구분) ① 여비는 국내와 국외로 나눈다.② 국내 여비는 별표 1에 따른다.'],
    부칙: { 부칙내용: ['부칙 <제12호, 2025.6.30.>이 규정은 승인한 날부터 시행한다.'] },
    별표: { 별표단위: [
      { 별표번호: '0001', 별표가지번호: '00', 별표구분: '별표', 별표제목: '국내 여비 지급 기준표', 별표서식파일링크: '/LSW/flDownload.do?flSeq=111' },
      { 별표번호: '0002', 별표가지번호: '00', 별표구분: '별표', 별표제목: '나쁜 링크', 별표서식파일링크: 'https://evil.example/x' },
    ] },
  },
};

describe('법제처 응답 다듬기', () => {
  it('목록은 고른 기관의 현행 규정만, 같은 규정은 새 판 하나', () => {
    const { rules, total } = parseRuleList(listPayload, '가상공단', 'pi');
    expect(total).toBe(4); // 법제처가 준 전체 수 그대로(거른 수가 아님)
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ seq: '200', ruleId: '10', title: '여비규정', org: '가상공단', effective: '2025-06-30', kind: 'pi' });
  });

  it('기관 이름은 띄어쓰기·법인 표시를 무시하고 맞댄다', () => {
    expect(orgNameKey('(재) 가상 공단')).toBe(orgNameKey('가상공단'));
    expect(orgNameKey('재단법인가상공단')).toBe(orgNameKey('가상공단'));
    expect(cleanRuleTitle('(가상 공단) 복무규정', '가상공단')).toBe('복무규정');
    expect(cleanRuleTitle('(다른공단) 복무규정', '가상공단')).toBe('(다른공단) 복무규정');
    expect(cleanOrgName('  가상\n공단 ')).toBe('가상 공단');
    expect(cleanOrgName('')).toBeNull();
    expect(cleanOrgName('가'.repeat(61))).toBeNull();
  });

  it('본문 파일에 조문·항 줄바꿈·부칙·별표 목록·출처가 들고 담당자·전화·키는 없다', () => {
    const r = renderRuleFile(bodyPayload, 'pi')!;
    expect(r.title).toBe('여비규정');
    expect(r.text).toContain('제2조(구분)\n① 여비는 국내와 국외로 나눈다.\n② 국내 여비는');
    expect(r.text).toContain('[부칙]\n부칙 <제12호, 2025.6.30.>이 규정은');
    expect(r.text).toContain('별표 1 국내 여비 지급 기준표 — 별도 파일');
    expect(r.text).toContain('출처: 국가법령정보센터 https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=200');
    expect(r.text!.split('\n')[0]).toBe('여비규정 (가상공단)');
    expect(r.text).toContain('시행일 2025-06-30, 발령일 2025-06-30, 발령번호 12, 일부개정. 출처:');
    expect(r.text).not.toContain('홍길동');
    expect(r.text).not.toContain('02-123-4567');
    expect(r.text).not.toMatch(/OC=/);
    expect(r.appendices).toEqual([{ no: '1', title: '별표 1 국내 여비 지급 기준표', url: 'https://www.law.go.kr/LSW/flDownload.do?flSeq=111' }]);
  });

  it('조문이 없고 첨부로만 오면 첨부 파일을, 둘 다 없으면 null', () => {
    const attachOnly = { AdmRulService: { 행정규칙기본정보: { ...bodyPayload.AdmRulService.행정규칙기본정보 }, 첨부파일: { 첨부파일명: ['본문.hwp'], 첨부파일링크: ['/LSW/flDownload.do?flSeq=9'] } } };
    const r = renderRuleFile(attachOnly, 'pi')!;
    expect(r.text).toBeNull();
    expect(r.bodyFiles).toEqual([{ no: '1', title: '본문.hwp', url: 'https://www.law.go.kr/LSW/flDownload.do?flSeq=9' }]);
    expect(renderRuleFile({ AdmRulService: { 행정규칙기본정보: { 행정규칙일련번호: '1' } } }, 'pi')).toBeNull();
    expect(renderRuleFile({ result: '실패', msg: '검증 실패' }, 'pi')).toBeNull();
  });

  it('작은 도우미', () => {
    expect(lawDate('20250230')).toBeNull();
    expect(lawDate('20250228')).toBe('2025-02-28');
    expect(appendixNo('0002', '03')).toBe('2의3');
    expect(lawFileUrl('/LSW/flDownload.do?flSeq=1')).toBe('https://www.law.go.kr/LSW/flDownload.do?flSeq=1');
    expect(lawFileUrl('/LSW/../x')).toBeNull();
    expect(fileExtension('기준표.HWP')).toBe('hwp');
    expect(fileExtension('x.exe')).toBeNull();
    expect(dispositionFileName('attachment; filename="%EA%B5%AD%EB%82%B4.hwp"')).toBe('국내.hwp');
    expect(dispositionFileName(null)).toBeNull();
  });

  it('만든 파일 이름은 올리기 검사를 통과한다', () => {
    for (const raw of ['..\\위험/이름:*?', '-앞대시', '.숨김', '[별표] 기준', 'a'.repeat(200)]) {
      const name = safeFileName(raw, 'txt');
      expect(checkUploadFile({ fileName: name, size: 10, mimeType: 'text/plain' }).ok, name).toBe(true);
    }
  });
});

describe('상태', () => {
  it('이미 넣음·개정됨·새것', () => {
    expect(ruleStatus({ ruleId: '10', seq: '200' }, [{ ruleId: '10', seq: '200' }])).toBe('imported');
    expect(ruleStatus({ ruleId: '10', seq: '200' }, [{ ruleId: '10', seq: '150' }])).toBe('revised');
    expect(ruleStatus({ ruleId: '10', seq: '200' }, [])).toBe('new');
  });

  it('metadata.source 읽기 — 꼴이 틀리면 null', () => {
    expect(sourceOf({ source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '200', effective: '2025-06-30' } }))
      .toEqual({ provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '200', effective: '2025-06-30' });
    expect(sourceOf({ source: { provider: 'other', target: 'pi', ruleId: '1', seq: '1' } })).toBeNull();
    expect(sourceOf({ source: { provider: 'law.go.kr', target: 'xx', ruleId: '1', seq: '1' } })).toBeNull();
    expect(sourceOf(null)).toBeNull();
  });

  it('목록 상태는 별표가 아니라 본문 파일로 정한다', () => {
    const { rules } = parseRuleList(listPayload, '가상공단', 'pi');
    const imported: ImportedDoc[] = [{ id: 'd1', agentId: 'a1', source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '150', effective: null, file: 'a1' } }];
    expect(withStates(rules, imported)[0].state).toBe('new');
    imported.push({ id: 'd2', agentId: 'a1', source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '150', effective: null } });
    expect(withStates(rules, imported)[0].state).toBe('revised');
  });

  it('번호 목록 — 1~20개 숫자만', () => {
    expect(parseSeqs(['1', '1', ' 2 '])).toEqual(['1', '2']);
    expect(parseSeqs([])).toBeNull();
    expect(parseSeqs(['x'])).toBeNull();
    expect(parseSeqs(Array.from({ length: 21 }, (_, i) => String(i)))).toBeNull();
  });
});

const target = { id: 'a1', tier: 'official', department_id: 'dep' } as unknown as AgentAccessInfo;

/** 번호마다 다른 규정(같은 기관) */
function ruleFor(seq: string) {
  const r = renderRuleFile(bodyPayload, 'pi')!;
  return seq === '200' ? r : { ...r, seq, ruleId: `r${seq}`.replace('r', '9'), title: `규정${seq}` };
}

function fakeDeps(over: Partial<ImportDeps> = {}) {
  const created: Parameters<ImportDeps['createDocument']>[0][] = [];
  const reading: string[] = [];
  let n = 0;
  const deps: ImportDeps = {
    fetchRule: async (_k, seq) => ruleFor(seq),
    download: async () => ({ bytes: Buffer.from('hwp'), fileName: '국내 여비 지급 기준표.hwp' }),
    importedDocs: async () => [],
    agentDocCount: async () => 0,
    createDocument: async (input) => { created.push(input); return `doc${++n}`; },
    startReading: async (id) => { reading.push(id); },
    now: () => 0,
    ...over,
  };
  return { deps, created, reading };
}

const input = {
  organizationId: 'org', kind: 'pi' as const, orgName: '가상 공단', seqs: ['200'], agentId: 'a1', target,
  actor: { userId: 'u1', departmentId: 'dep' },
};

describe('넣기', () => {
  it('본문 .txt와 별표를 넣고 읽기를 건다', async () => {
    const { deps, created, reading } = fakeDeps();
    const [r] = await importRules(deps, input);
    expect(r).toMatchObject({ status: 'imported', files: 2, filesFailed: 0, replaced: false, title: '여비규정' });
    expect(created[0].file).toMatchObject({ ext: 'txt', fileName: '여비규정.txt', title: '여비규정' });
    expect(created[0].source).toEqual({ provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '200', effective: '2025-06-30' });
    expect(created[0].effectiveFrom).toBe('2025-06-30');
    expect(created[1].file).toMatchObject({ ext: 'hwp', fileKey: 'a1', fileName: '여비규정 별표 1 국내 여비 지급 기준표.hwp' });
    expect(created[1].source.file).toBe('a1');
    expect(reading).toEqual(['doc1', 'doc2']);
  });

  it('같은 판이 이미 있으면 넣지 않고, 옛 판이 있으면 replaces_id로 잇는다', async () => {
    const same = fakeDeps({ importedDocs: async () => [{ id: 'old', agentId: 'a1', source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '200', effective: null } }] });
    expect((await importRules(same.deps, input))[0].status).toBe('already');
    expect(same.created).toHaveLength(0);

    const older = fakeDeps({ importedDocs: async () => [
      { id: 'oldMain', agentId: 'a1', source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '150', effective: null } },
      { id: 'oldApp', agentId: 'a1', source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '150', effective: null, file: 'a1' } },
      { id: 'otherAgent', agentId: 'a2', source: { provider: 'law.go.kr', target: 'pi', ruleId: '10', seq: '200', effective: null } },
    ] });
    const [r] = await importRules(older.deps, input);
    expect(r).toMatchObject({ status: 'imported', replaced: true });
    expect(older.created.map((c) => c.replacesId)).toEqual(['oldMain', 'oldApp']);
  });

  it('본문에 시행일이 없으면 목록의 시행일을 쓴다', async () => {
    const { deps, created } = fakeDeps({ fetchRule: async () => ({ ...ruleFor('200'), effective: null }) });
    await importRules(deps, { ...input, listEffective: { '200': '2026-01-01' } });
    expect(created[0].effectiveFrom).toBe('2026-01-01');
    expect(created[0].source.effective).toBe('2026-01-01');
  });

  it('폐지된 규정은 넣지 않는다', async () => {
    const { deps, created } = fakeDeps({ fetchRule: async () => ({ ...ruleFor('200'), abolished: true }) });
    const [r] = await importRules(deps, input);
    expect(r).toMatchObject({ status: 'failed', message: '폐지된 규정이라 넣지 않았습니다.' });
    expect(created).toHaveLength(0);
  });

  it('다른 기관의 규정 번호는 넣지 않는다', async () => {
    const { deps, created } = fakeDeps();
    const [r] = await importRules(deps, { ...input, orgName: '다른공단' });
    expect(r.status).toBe('failed');
    expect(created).toHaveLength(0);
  });

  it('별표를 못 받아도 본문은 넣고 알린다, 본문 실패는 그 규정만', async () => {
    const a = fakeDeps({ download: async () => { throw new Error('법제처 파일을 받지 못했습니다(HTTP 500).'); } });
    const [r] = await importRules(a.deps, input);
    expect(r).toMatchObject({ status: 'imported', files: 1, filesFailed: 1 });
    expect(r.message).toContain('HTTP 500');

    const b = fakeDeps({ fetchRule: async (_k, seq) => { if (seq === '1') throw new Error('끊김'); return renderRuleFile(bodyPayload, 'pi')!; } });
    const rs = await importRules(b.deps, { ...input, seqs: ['1', '200'] });
    expect(rs.map((x) => x.status)).toEqual(['failed', 'imported']);
  });

  it('비서 문서 상한에 닿으면 남은 것은 건너뛴다', async () => {
    const { deps, created } = fakeDeps({ agentDocCount: async () => 299 });
    const rs = await importRules(deps, { ...input, seqs: ['200', '201'] });
    expect(created).toHaveLength(1);
    expect(rs[0]).toMatchObject({ status: 'imported', files: 1, filesFailed: 1 });
    expect(rs[1].status).toBe('skipped');
  });

  it('시간 예산을 넘으면 남은 규정은 건너뛴다', async () => {
    let t = 0;
    const { deps } = fakeDeps({ now: () => t, fetchRule: async (_k, seq) => { t += 150_000; return ruleFor(seq); } });
    const rs = await importRules(deps, { ...input, seqs: ['200', '201', '202'] });
    expect(rs.map((x) => x.status)).toEqual(['imported', 'imported', 'skipped']);
  });
});

describe('잇기', () => {
  it('라우트 목록·보안 이벤트 이름표', () => {
    expect(API_ROUTES).toContain('admin/public-rules');
    expect(SECURITY_EVENT_LABELS.public_rules_imported).toBeTruthy();
  });

  it('라우트는 기관 전체 관리자만·대리 접근 넣기 403·키를 응답에 싣지 않는다', () => {
    const src = readFileSync('src/app/api/admin/public-rules/route.ts', 'utf8');
    expect(src.match(/isAdminSession\(session\)/g)?.length).toBe(2);
    expect(src.match(/managesWholeOrganization/g)?.length).toBe(2);
    expect(src).toContain('isImpersonating) return jsonError');
    expect(src).not.toContain('LAW_API_OC');
    const client = readFileSync('src/lib/public-rules/law-client.ts', 'utf8');
    expect(client).not.toMatch(/message[^\n]*LAW_API_OC/);
  });
});
