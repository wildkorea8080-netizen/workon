import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { fileKind, sniff, kindProblem, hwp5SectionText, xmlTexts, rankPassages, labReport, type LabFileResult } from '@/lib/local-folder-lab/spec';

/**
 * 2026-12-25 — 로컬 폴더 참조(C1)의 사전 시험 화면(`/my/local-folder-test`). 제품 기능이 아니라 버리는 화면이다:
 * 브라우저에서 폴더를 고르고(허용이 기억되는지), 한글·PDF·엑셀·워드를 읽고, 개인정보가 든 파일을 빼고,
 * 관련 부분을 고르는 일이 웹으로 되는지 잰다. 아무것도 서버로 보내지 않는다.
 */
const u16 = (codes: number[]) => { const b = new Uint8Array(codes.length * 2); codes.forEach((c, i) => { b[i * 2] = c & 255; b[i * 2 + 1] = c >> 8; }); return b; };
const record = (tag: number, level: number, body: Uint8Array) => {
  const big = body.length >= 0xfff;
  const head = (tag & 0x3ff) | ((level & 0x3ff) << 10) | ((big ? 0xfff : body.length) << 20);
  const out = new Uint8Array(4 + (big ? 4 : 0) + body.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, head >>> 0, true);
  if (big) v.setUint32(4, body.length, true);
  out.set(body, big ? 8 : 4);
  return out;
};
const cat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const chars = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('형식 가르기', () => {
  it('확장자로 종류를, 앞 바이트로 실제 꼴을', () => {
    expect(fileKind('여비규정.HWP')).toBe('hwp');
    expect(fileKind('a.b.hwpx')).toBe('hwpx');
    expect(fileKind('표.xlsx')).toBe('xlsx');
    expect(fileKind('사진.png')).toBeNull();
    expect(fileKind('이름없음')).toBeNull();
    expect(sniff(new Uint8Array([0x50, 0x4b, 3, 4]))).toBe('zip');
    expect(sniff(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe('cfb');
    expect(sniff(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf');
    expect(sniff(new Uint8Array([1, 2, 3, 4]))).toBe('other');
    expect(sniff(new Uint8Array([]))).toBe('other');
  });
  it('확장자와 실제 꼴이 다르면 까닭을 말한다(문서 보안 프로그램이 암호화한 파일을 가르려고)', () => {
    expect(kindProblem('docx', 'zip')).toBeNull();
    expect(kindProblem('hwp', 'cfb')).toBeNull();
    expect(kindProblem('hwp', 'zip')).toBeNull(); // 이름만 .hwp인 HWPX
    expect(kindProblem('pdf', 'pdf')).toBeNull();
    expect(kindProblem('txt', 'other')).toBeNull();
    expect(kindProblem('xlsx', 'other')).toContain('암호화');
    expect(kindProblem('pdf', 'other')).toContain('암호화');
    expect(kindProblem('docx', 'cfb')).toContain('암호');
  });
});

describe('한글(HWP 5.0) 본문 글', () => {
  it('문단 글 레코드만 읽고 문단마다 줄을 바꾼다', () => {
    const section = cat(
      record(66, 0, new Uint8Array(22)),              // 문단 머리 — 건너뜀
      record(67, 1, u16(chars('제1조 목적'))),
      record(68, 1, new Uint8Array(8)),               // 글자 모양 — 건너뜀
      record(67, 1, u16(chars('여비는 실비로 지급한다.'))),
    );
    expect(hwp5SectionText(section)).toBe('제1조 목적\n여비는 실비로 지급한다.\n');
  });
  it('컨트롤 글자는 8칸을 건너뛰고(탭은 탭으로), 줄바꿈은 줄바꿈으로', () => {
    const body = u16([...chars('가'), 9, 0, 0, 0, 0, 0, 0, 9, ...chars('나'), 11, 1, 2, 3, 4, 5, 6, 11, ...chars('다'), 10, ...chars('라'), 13]);
    expect(hwp5SectionText(record(67, 0, body))).toBe('가\t나다\n라\n');
  });
  it('큰 레코드(크기 칸 0xFFF)와 깨진 끝에서도 멈추지 않는다', () => {
    const long = '가'.repeat(3000);
    expect(hwp5SectionText(record(67, 0, u16(chars(long))))).toBe(`${long}\n`);
    const cut = record(67, 0, u16(chars('온전한 글'))).slice(0, 8);
    expect(() => hwp5SectionText(cut)).not.toThrow();
    expect(hwp5SectionText(new Uint8Array([1, 2]))).toBe('');
  });
});

describe('XML에서 글 꺼내기(HWPX·파워포인트·엑셀 공유 글)', () => {
  it('그 태그의 글만, 엔티티를 풀어', () => {
    expect(xmlTexts('<hp:p><hp:run><hp:t>여비 &amp; 수당</hp:t></hp:run><hp:t xml:space="preserve"> 2항</hp:t></hp:p>', 'hp:t')).toEqual(['여비 & 수당', ' 2항']);
    expect(xmlTexts('<a:t>가</a:t><a:tab/><a:t>&lt;나&gt;</a:t>', 'a:t')).toEqual(['가', '<나>']);
    expect(xmlTexts('<t>1</t><tt>아님</tt><t/>', 't')).toEqual(['1']);
    expect(xmlTexts('', 't')).toEqual([]);
  });
});

describe('관련 부분 고르기', () => {
  const docs = [
    { name: '여비규정.hwp', text: '제1조 목적\n\n제12조 국외 출장 여비는 별표 2에 따라 지급한다. 국외 출장은 사전 승인을 받는다.\n\n제20조 보칙' },
    { name: '복무규정.hwp', text: '제5조 연가는 연 15일로 한다.\n\n제6조 출장 명령은 부서장이 한다.' },
  ];
  it('질문 낱말이 많이 든 문단을 먼저, 파일 이름과 함께', () => {
    const hits = rankPassages(docs, '국외 출장 여비', 3);
    expect(hits[0]).toMatchObject({ name: '여비규정.hwp' });
    expect(hits[0].text).toContain('별표 2');
    expect(hits.map((h) => h.name)).toContain('복무규정.hwp');
    expect(hits.length).toBeLessThanOrEqual(3);
  });
  it('맞는 것이 없거나 질문이 비면 없음, 긴 문단은 자른다', () => {
    expect(rankPassages(docs, '급식 단가', 3)).toEqual([]);
    expect(rankPassages(docs, '  ', 3)).toEqual([]);
    const long = rankPassages([{ name: 'a.txt', text: `출장 ${'가'.repeat(2000)}` }], '출장', 1);
    expect([...long[0].text].length).toBeLessThanOrEqual(601);
  });
});

describe('결과 글 — 붙여 넣어 알릴 수 있게, 파일 이름·내용 없이', () => {
  const files: LabFileResult[] = [
    { kind: 'hwp', status: 'read', chars: 1200, ms: 30, bytes: 40000 },
    { kind: 'hwp', status: 'failed', reason: '배포용 문서', chars: 0, ms: 2, bytes: 100 },
    { kind: 'pdf', status: 'read', chars: 0, ms: 80, bytes: 900000 },
    { kind: 'xlsx', status: 'pii', chars: 300, ms: 12, bytes: 2000 },
    { kind: 'docx', status: 'mismatch', reason: '암호화', chars: 0, ms: 1, bytes: 10 },
  ];
  it('종류마다 수·읽음·글 없음·개인정보·형식 다름·실패 까닭, 걸린 시간', () => {
    const text = labReport({ userAgent: 'UA/1.0', pickerSupported: true, permissionRemembered: 'granted', skipped: 7, walkMs: 120, files });
    expect(text).toContain('UA/1.0');
    expect(text).toContain('폴더 고르기: 됨');
    expect(text).toContain('다시 열었을 때 허용: granted');
    expect(text).toContain('읽지 않은 형식 7개');
    expect(text).toMatch(/hwp: 2개 · 읽음 1 · 실패 1\(배포용 문서 1\)/);
    expect(text).toMatch(/pdf: 1개 · 읽음 1\(글 없음 1\)/);
    expect(text).toMatch(/xlsx: 1개 · 읽음 0 · 개인정보로 뺌 1/);
    expect(text).toMatch(/docx: 1개 · 읽음 0 · 형식 다름 1/);
    expect(text).toContain('훑기 120ms');
  });
  it('폴더 고르기를 못 하는 브라우저도 그렇게 적는다', () => {
    expect(labReport({ userAgent: 'X', pickerSupported: false, permissionRemembered: null, skipped: 0, walkMs: 0, files: [] })).toContain('폴더 고르기: 안 됨');
  });
});

describe('화면', () => {
  it('서버로 아무것도 보내지 않는다(fetch·requestJson 없음), 로그인한 사람만(/my 아래)', () => {
    const src = readFileSync('src/app/my/local-folder-test/page.tsx', 'utf8');
    expect(src).not.toMatch(/\bfetch\(|requestJson\(|fetchOkJson\(/);
    expect(src).toContain('showDirectoryPicker');
    expect(src).toContain("scanPii(");
    expect(src).toContain('시험 화면');
  });
  it('PDF 읽개는 서버와 같은 pdf.js를 정적 파일로 둔다', () => {
    expect(existsSync('public/lab/pdfjs/pdf.js')).toBe(true);
    expect(existsSync('public/lab/pdfjs/pdf.worker.js')).toBe(true);
  });
});
