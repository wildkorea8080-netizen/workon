// 법령 본문의 '목'(가·나·다…)(2026-12-13) — 기본 앱 '계약 방법 검토'를 실제 법령 조회·실제 모델로 돌리자
// 지방계약법 시행령 제25조 제1항 제5호가 '다음 각 목의 어느 하나에 해당하는 계약'까지만 오고 소액 수의계약 금액(목)이 빠져
// 모델이 추정가격과 기준을 맞대지 못했다. 조문 그리기가 항 → 호까지만 읽고 호 아래 목을 버렸다.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { executeAppLookup } from '@/lib/connectors';

const search = { LawSearch: { totalCnt: 1, law: [{ 법령명한글: '지방자치단체를 당사자로 하는 계약에 관한 법률 시행령', 법령일련번호: '333' }] } };
const detail = { 법령: { 기본정보: { 법령명_한글: '지방자치단체를 당사자로 하는 계약에 관한 법률 시행령', 시행일자: '20261124' }, 조문: { 조문단위: [
  { 조문번호: '25', 조문여부: '조문', 조문내용: '제25조(수의계약에 의할 수 있는 경우)', 항: [{
    항내용: '① 지방자치단체의 장 또는 계약담당자는 다음 각 호의 어느 하나에 해당하는 경우에는 수의계약을 할 수 있다.',
    호: [
      { 호번호: '4.', 호내용: '4. 특정인의 기술이 필요한 경우' },
      { 호번호: '5.', 호내용: '5. 다음 각 목의 어느 하나에 해당하는 계약', 목: [
        { 목번호: '가.', 목내용: '가. 추정가격이 2억원 이하인 종합공사' },
        { 목번호: '나.', 목내용: ['나. 추정가격이 2천만원 이하인 물품의 제조ㆍ구매계약 또는 용역계약', '  (계속 줄)'] },
      ] },
      { 호번호: '6.', 호내용: '6. 다른 법률에 따른 경우', 목: { 목번호: '가.', 목내용: '가. 한 목뿐인 경우' } },
      { 호번호: '7.', 호내용: '7. 겹 배열', 목: [{ 목번호: '바.', 목내용: [['바. 다음 기업과 체결하는 계약.', '      1) 여성기업']] }] },
    ],
  }] },
] } } };

describe('법령 본문의 목', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('호 아래 목(배열·한 개·여러 줄)을 호 다음 줄에 싣는다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('lawSearch.do') ? search : detail), { status: 200 })));
    const result = await executeAppLookup('law_article', { query: '지방자치단체를 당사자로 하는 계약에 관한 법률 시행령', article: '25' });
    expect(result.isError).toBeFalsy();
    const text = result.content;
    expect(text).toContain('5. 다음 각 목의 어느 하나에 해당하는 계약');
    expect(text).toContain('가. 추정가격이 2억원 이하인 종합공사');
    expect(text).toContain('나. 추정가격이 2천만원 이하인 물품의 제조ㆍ구매계약 또는 용역계약');
    expect(text).toContain('(계속 줄)');
    expect(text).toContain('가. 한 목뿐인 경우');
    // 겹 배열로 온 여러 줄 목은 쉼표가 아니라 줄로
    expect(text).toContain('바. 다음 기업과 체결하는 계약.\n      1) 여성기업');
    expect(text).not.toContain('계약.,');
    // 순서 — 5호 → 그 목 → 6호
    expect(text.indexOf('5. 다음')).toBeLessThan(text.indexOf('가. 추정가격'));
    expect(text.indexOf('나. 추정가격')).toBeLessThan(text.indexOf('6. 다른'));
  });
});

describe('첨부파일로만 오는 행정규칙', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('본문 글이 없으면 원문 주소와 첨부파일 이름을 알린다(지어내지 않음)', async () => {
    const admSearch = { AdmRulSearch: { totalCnt: 1, admrul: [{ 행정규칙명: '지방자치단체 입찰 및 계약집행기준', 행정규칙일련번호: '2100000' }] } };
    const admDetail = { AdmRulService: { 행정규칙기본정보: { 행정규칙명: '지방자치단체 입찰 및 계약집행기준' }, 조문내용: '', 부칙: '',
      첨부파일: { 첨부파일링크: ['http://law.go.kr/flDownload.do?flSeq=1', 'http://law.go.kr/flDownload.do?flSeq=2'], 첨부파일명: ['[개정전문] 기준.hwpx', '[개정전문] 기준.pdf'] } } };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('lawSearch.do') ? admSearch : admDetail), { status: 200 })));
    const result = await executeAppLookup('admrul_article', { query: '지방자치단체 입찰 및 계약집행기준' });
    expect(result.isError).toBe(true);
    expect(result.content).toContain('첨부파일로만 제공');
    expect(result.content).toContain('(첨부: [개정전문] 기준.hwpx, [개정전문] 기준.pdf)');
    // 앱은 실패 글을 200자에서 자른다 — 원문 주소가 그 안에
    expect(result.content.slice(0, 200)).toMatch(/law\.go\.kr\/.*2100000/);
  });
});
