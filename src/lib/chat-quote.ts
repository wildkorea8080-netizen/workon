// src/lib/chat-quote.ts
// 답변 일부로 이어 묻기(2026-11-29) — 긴 답에서 한 문단을 골라 "이 부분을 개조식으로" 같이 물을 때,
// 예전엔 그 글을 복사해 입력창에 붙여야 했다. 고른 글을 인용(`> `) 꼴로 입력창에 넣는다. 화면 공용 잎 파일

import { stripLineEndBlanks } from './text-trim';

export const QUOTE_MAX_CHARS = 1500;

type NodeLike = unknown;
type SelectionLike = {
  isCollapsed: boolean;
  rangeCount: number;
  anchorNode: NodeLike;
  focusNode: NodeLike;
  toString: () => string;
};
type RootLike = { contains: (node: never) => boolean };

/** 고른 글이 이 답변 안에서 시작해 이 답변 안에서 끝날 때만 그 글을 — 다른 말풍선에 걸친 고르기는 받지 않는다 */
export function selectedTextWithin(sel: SelectionLike | null | undefined, root: RootLike | null | undefined): string {
  if (!sel || !root || sel.isCollapsed || sel.rangeCount === 0) return '';
  if (!sel.anchorNode || !sel.focusNode) return '';
  if (!root.contains(sel.anchorNode as never) || !root.contains(sel.focusNode as never)) return '';
  return sel.toString().trim();
}

/** 고른 글 → 인용 줄. 빈 줄이 여럿이면 하나로, 길면 앞 1,500자만 */
export function quoteBlock(selected: string): string {
  let text = stripLineEndBlanks(selected.replace(/\r\n?/g, '\n'), { lineEnds: 'newline' }).replace(/\n{3,}/g, '\n\n').trim();
  if (!text) return '';
  if (text.length > QUOTE_MAX_CHARS) text = `${text.slice(0, QUOTE_MAX_CHARS).trimEnd()}…`;
  return text.split('\n').map((line) => (line === '' ? '>' : `> ${line}`)).join('\n');
}

/** 입력창에 넣기 — 비었으면 인용만, 적은 글이 있으면 그 뒤에. 끝에 빈 줄을 두어 이어서 물을 자리를 남긴다 */
export function insertQuote(current: string, selected: string): string {
  const quote = quoteBlock(selected);
  if (!quote) return current;
  const head = current.trimEnd();
  return head ? `${head}\n\n${quote}\n\n` : `${quote}\n\n`;
}

export const QUOTE_BUTTON_TEXT = '이 부분으로 묻기';
