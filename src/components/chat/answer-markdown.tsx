// src/components/chat/answer-markdown.tsx
// 답 글(마크다운)의 모양 — 표·제목·목록·인용·굵게(2026-12-15).
// 이 프로젝트에는 Tailwind typography 플러그인이 없어 `prose`가 아무 모양도 주지 않는다. 대화 화면만 모양을 정해 두어
// 직원 바로 묻기·앱 실행 결과·공지의 표는 칸 선 없이, 제목은 본문과 같은 글자로 보였다. 마크다운을 그리는 곳은 이것을 펼쳐 쓴다
// (`components={{ ...ANSWER_MARKDOWN_COMPONENTS, a: … }}` — 링크·코드 블록은 화면마다 다르다).
import type { Components } from 'react-markdown';

export const ANSWER_MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-0.5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-0.5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  h1: ({ children }) => <h1 className="text-base font-bold mb-2">{children}</h1>,
  h2: ({ children }) => <h2 className="text-sm font-bold mb-1.5">{children}</h2>,
  h3: ({ children }) => <h3 className="text-sm font-semibold mb-1">{children}</h3>,
  hr: () => <hr className="my-3 border-slate-200" />,
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-slate-300 pl-3 italic text-slate-600 my-2">{children}</blockquote>
  ),
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  // 표 — 공공기관 문서의 핵심이라 좁은 화면에서도 읽혀야 한다. 넘칠 때 페이지 전체가 가로로 밀리지 않도록 표만 스크롤시킨다
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full text-xs border-collapse">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-slate-50">{children}</thead>,
  th: ({ children }) => (
    <th className="px-3 py-2 text-left font-semibold text-slate-700 border-b border-slate-200 whitespace-nowrap">{children}</th>
  ),
  td: ({ children }) => <td className="px-3 py-2 align-top border-b border-slate-100 text-slate-700">{children}</td>,
  code: ({ children }) => <code className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-200 text-slate-800">{children}</code>,
};

const ZWSP = '\u200B';
const PUNCT = /[\p{P}\p{S}]/u;
const WORD = /[\p{L}\p{N}]/u;

/**
 * 한국어 굵게 고치기(2026-12-15) — CommonMark는 닫는 `**` 앞이 문장 부호이고 뒤가 글자면 닫는 표시로 보지 않는다.
 * `**담당 부서(인사·총무 담당)**에`처럼 괄호·따옴표로 끝난 굵은 글 뒤에 조사가 붙으면 별표가 그대로 보였다(여는 쪽도 같다).
 * 그 자리에만 보이지 않는 글자(U+200B)를 끼워 표시가 되게 한다 — **그릴 때만** 쓴다(복사·저장 글은 원래 답 그대로). 코드 블록은 건드리지 않는다
 */
export function fixKoreanEmphasis(markdown: string): string {
  let fenced = false;
  return markdown.split('\n').map((line) => {
    if (/^\s*```/.test(line)) { fenced = !fenced; return line; }
    if (fenced || !line.includes('**')) return line;
    return line.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, (m: string, inner: string, offset: number, whole: string) => {
      const before = whole[offset - 1] ?? '';
      const after = whole[offset + m.length] ?? '';
      let out = inner;
      if (PUNCT.test(inner[0]) && WORD.test(before)) out = ZWSP + out;
      if (PUNCT.test(inner[inner.length - 1]) && WORD.test(after)) out += ZWSP;
      return `**${out}**`;
    });
  }).join('\n');
}
