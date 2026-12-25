import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportView } from '@/components/chat/ReportView';
import { isReportLike, reportHeadingId, reportOutline, reportTitle, REPORT_VIEW_BUTTON } from '@/lib/report-outline';

/**
 * 긴 답을 '보고서 보기'로(2026-12-25, 2차 묶음 B3) — 제목이 셋 이상인 답·앱 결과를 넓은 창에서 왼쪽 목차와 함께 본다.
 * 목차는 답 글의 제목 줄에서 뽑고, 화면은 제목을 그 차례대로 자리 이름을 붙여 그린다. 내려받기는 지금의 한글 파일 내보내기.
 */
describe('목차 뽑기', () => {
  const md = ['# 2027년 **청년 창업** 지원 계획', '', '본문', '## 1. 추진 배경', '글', '### 가. [현황](https://x.kr)', '```', '# 코드 안의 줄', '```', '## 2. `예산` ##', '#제목아님', '####  넷째 단계는 뺌', '   ## 들여 쓴 제목'].join('\n');

  it('# ~ ### 제목만, 코드 블록 안은 빼고, 강조·링크·코드 기호는 뗀다', () => {
    expect(reportOutline(md).map(({ level, text }) => ({ level, text }))).toEqual([
      { level: 1, text: '2027년 청년 창업 지원 계획' },
      { level: 2, text: '1. 추진 배경' },
      { level: 3, text: '가. 현황' },
      { level: 2, text: '2. 예산' },
      { level: 2, text: '들여 쓴 제목' },
    ]);
  });

  it('제목이 셋 이상일 때만 보고서 보기를 권한다', () => {
    expect(isReportLike(md)).toBe(true);
    expect(isReportLike('# 하나\n글\n## 둘')).toBe(false);
    expect(isReportLike('제목 없는 긴 글 '.repeat(500))).toBe(false);
    expect(isReportLike('')).toBe(false);
  });

  it('제목·자리 이름, 긴 제목은 자르고, 제목이 아주 많아도 멈춘다', () => {
    expect(reportTitle(reportOutline(md))).toBe('2027년 청년 창업 지원 계획');
    expect(reportTitle([])).toBe(REPORT_VIEW_BUTTON);
    expect(reportHeadingId(3)).toBe('report-h-3');
    expect(reportOutline(`## ${'가'.repeat(200)}`)[0].text.length).toBe(81);
    expect(reportOutline(Array.from({ length: 500 }, (_, i) => `## ${i}`).join('\n')).length).toBe(200);
    // 닫히지 않은 코드 블록 뒤의 줄은 제목이 아니다
    expect(reportOutline('## 앞\n```\n## 안')).toEqual([{ level: 2, text: '앞', line: 1 }]);
    // 줄 번호 — 화면이 그린 제목과 맞대는 열쇠
    expect(reportOutline(md).map((o) => o.line)).toEqual([1, 4, 6, 10, 13]);
  });
});

describe('보고서 보기 창을 실제로 그려 본다', () => {
  const md = ['# 계획서', '머리글', '## 1. 배경', '```', '# 코드', '```', '## 2. **예산**(안)은', '| 가 | 나 |', '|---|---|', '| 1 | 2 |', '### 가. 세부'].join('\n');
  const html = renderToStaticMarkup(createElement(ReportView, { content: md, onClose: () => {} }));

  it('그린 제목이 목차와 같은 차례의 자리 이름을 받는다(코드 블록 안의 # 줄은 제목이 아님)', () => {
    expect(html).toMatch(/<h1 id="report-h-0"[^>]*>계획서<\/h1>/);
    expect(html).toMatch(/<h2 id="report-h-1"[^>]*>1\. 배경<\/h2>/);
    expect(html).toMatch(/<h2 id="report-h-2"/);
    expect(html).toMatch(/<h3 id="report-h-3"[^>]*>가\. 세부<\/h3>/);
    expect(html).not.toContain('report-h-4');
    expect((html.match(/id="report-h-/g) ?? []).length).toBe(4);
  });

  it('목차 네 줄과 표·닫기·복사가 있고, 내보내기 칸을 주지 않으면 그 단추는 없다', () => {
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    expect((nav.match(/<li>/g) ?? []).length).toBe(4);
    expect(nav).toContain('2. 예산(안)은');
    expect(html).toContain('<table');
    expect(html).toContain('닫기');
    expect(html).toContain('복사');
    expect(html).not.toContain('한글 파일로 받기');
    const withExport = renderToStaticMarkup(createElement(ReportView, { content: md, onClose: () => {}, exportSlot: createElement('div', null, 'x') }));
    expect(withExport).toContain('한글 파일로 받기');
  });
});

describe('화면 연결', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('보고서 보기 창 — 대화 창 꼴·Esc로 닫기·목차는 차례대로 자리 이름', () => {
    const ui = read('src/components/chat/ReportView.tsx');
    expect(ui).toContain('role="dialog"');
    expect(ui).toContain('aria-modal="true"');
    expect(ui).toContain("e.key === 'Escape'");
    expect(ui).toContain('reportHeadingId(');
    expect(ui).toContain('isReportLike(');
    expect(ui).toContain('ANSWER_MARKDOWN_COMPONENTS');
    // 긴 코드 줄은 줄을 바꾼다(창이 옆으로 밀리지 않게)
    expect(ui).toMatch(/pre: [^\n]*whitespace-pre-wrap/);
    expect(ui).not.toMatch(/instanceof Error \? /);
    expect(ui).not.toMatch(/#003087|bg-blue-|text-blue-/);
  });

  it('대화의 답과 앱 실행 결과에 단추가 붙는다(흘러나오는 중·오류 답에는 없음)', () => {
    const chat = read('src/components/chat/ChatInterface.tsx');
    expect(chat).toContain('<ReportViewButton');
    const at = chat.indexOf('<ReportViewButton');
    const guard = chat.slice(chat.lastIndexOf('{conversationId', at), at);
    expect(guard).toContain('!msg.error');
    expect(guard).toContain('!msg.refusal');
    expect(read('src/app/apps/run/page.tsx')).toMatch(/finished && result && <ReportViewButton/);
  });
});
