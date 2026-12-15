/**
 * 줄 끝 공백 지우기·끝 줄바꿈 세기 — 정규식 대신 한 번 훑기로(잎 파일, 화면도 씀).
 *
 * 2026-12-15 — 정규식을 긴 공백으로 재 보니 `/[ \t]+$/gm`은 공백 40,000자에 5초(제곱), `/\n\s*\n\s*$/`는 빈 줄 4,000개에
 * 17초(세제곱)였다. 앞의 것은 업무 문서 칸·모델 글을 다듬을 때, 뒤의 것은 도구를 돈 뒤 답 글마다 돈다 — 그동안 서버 한 인스턴스의
 * 다른 요청이 멈춘다. 같은 일을 글자 하나씩 한 번 훑어서 한다.
 */

const isLineEnd = (c: string) => c === '\n' || c === '\r' || c === ' ' || c === ' ';
const isSpaceTab = (c: string) => c === ' ' || c === '\t';

/**
 * 줄 끝의 '빈 글자'를 지운다.
 * - `lineEnds: 'all'`(기본) — `\n`·`\r`·` `·` ` 앞과 글 끝: 정규식 `/[ \t]+$/gm`과 같다
 * - `lineEnds: 'newline'` — `\n` 앞만(글 끝은 그대로): `/[ \t]+\n/g` → `'\n'`과 같다
 * - `blank` — 지울 글자(기본 공백·탭). `/[^\S\n]*\n/g`처럼 줄바꿈이 아닌 모든 공백이면 `(c) => /\s/.test(c) && c !== '\n'`
 */
export function stripLineEndBlanks(
  text: string,
  opts: { lineEnds?: 'all' | 'newline'; blank?: (c: string) => boolean } = {},
): string {
  const lineEnds = opts.lineEnds ?? 'all';
  const blank = opts.blank ?? isSpaceTab;
  const atLineEnd = lineEnds === 'all' ? isLineEnd : (c: string) => c === '\n';
  let out = '';
  let runStart = -1; // 지금 이어지는 빈 글자의 시작
  let copied = 0; // out에 옮긴 끝
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (blank(c) && !atLineEnd(c)) {
      if (runStart < 0) runStart = i;
      continue;
    }
    if (runStart >= 0 && atLineEnd(c)) {
      out += text.slice(copied, runStart);
      copied = i;
    }
    runStart = -1;
  }
  if (runStart >= 0 && lineEnds === 'all') return out + text.slice(copied, runStart);
  return out + text.slice(copied);
}

/** 글 끝 공백(trimEnd가 지우는 것) 안의 `\n` 수 — `/\n\s*\n\s*$/`(둘 이상)·`/\n\s*$/`(하나 이상)를 대신한다 */
export function trailingNewlines(text: string): number {
  let n = 0;
  for (let i = text.trimEnd().length; i < text.length; i += 1) if (text[i] === '\n') n += 1;
  return n;
}
