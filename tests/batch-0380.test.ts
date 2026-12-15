// tests/batch-0380.test.ts
// 입력형 앱 실행 화면의 결과를 마크다운으로(2026-12-01) — 글 그대로(whitespace-pre-wrap) 그려 '## 제목'·'**굵게**'가
// 기호째 보이고 복사에도 붙었다(운영 핵심 흐름 점검에서 찾음). 대화 화면(MessageBubble)과 같은 ReactMarkdown + remark-gfm
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

describe('앱 실행 결과 그리기', () => {
  const page = readFileSync('src/app/apps/run/page.tsx', 'utf8');
  it('결과는 마크다운으로 그린다', () => {
    expect(page).toContain("import ReactMarkdown from 'react-markdown';");
    expect(page).toContain("import remarkGfm from 'remark-gfm';");
    expect(page).toContain('<ReactMarkdown remarkPlugins={[remarkGfm]} components={ANSWER_MARKDOWN_COMPONENTS}>{fixKoreanEmphasis(result)}</ReactMarkdown>');
  });
  it('결과를 글 그대로 그리던 꼴이 돌아오지 않는다', () => {
    expect(page).not.toMatch(/whitespace-pre-wrap[^"]*">\{result \|\|/);
  });
});
