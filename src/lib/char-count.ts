// src/lib/char-count.ts
// 답변 글자 수(2026-11-30) — 경영평가 실적 문안·공모 신청서·보도자료처럼 '○○자 이내' 칸에 옮길 글이 많은데,
// 답을 한글에 붙여 문서 정보를 열어 봐야 몇 자인지 알았다. 붙여 넣을 글(기호를 뗀 글) 그대로 센다.
// 아무것도 import하지 않는 잎 파일 — 화면이 쓴다

export interface CharCount {
  /** 공백 포함(줄바꿈·탭은 빼고) */
  withSpaces: number;
  /** 공백 제외 */
  withoutSpaces: number;
}

/** 글자 수 — 한글 한 글자·이모지 하나를 한 자로(코드 포인트). 줄바꿈과 표 칸 사이(탭)는 글자로 치지 않는다 */
export function charCount(text: string): CharCount {
  let withSpaces = 0;
  let withoutSpaces = 0;
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    withSpaces += 1;
    if (!/\s/u.test(ch)) withoutSpaces += 1;
  }
  return { withSpaces, withoutSpaces };
}

export function charCountLabel(count: CharCount): string {
  return `${count.withSpaces.toLocaleString('ko-KR')}자 · 공백 빼면 ${count.withoutSpaces.toLocaleString('ko-KR')}자`;
}

export const CHAR_COUNT_BUTTON_TEXT = '글자 수';
