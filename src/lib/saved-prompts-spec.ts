// 자주 쓰는 문구(2026-11-29, 0138)의 꼴과 다듬기 — 화면도 쓰므로 잎 파일(text-trim)만 가져온다

import { stripLineEndBlanks } from './text-trim';

export type SavedPrompt = { id: string; title: string; body: string; created_at: string };

export const SAVED_PROMPT_MAX = 50;
export const SAVED_PROMPT_TITLE_MAX = 40;
export const SAVED_PROMPT_BODY_MAX = 4000;
export const SAVED_PROMPTS_UNREAD = '자주 쓰는 문구를 지금 불러오지 못했습니다.';

/** 이름 — NFC·제어/보이지 않는 글자 빼기·공백 하나로. 1~40자가 아니면 null */
export function cleanPromptTitle(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return t.length >= 1 && t.length <= SAVED_PROMPT_TITLE_MAX ? t : null;
}

/** 글 — 줄바꿈은 남기고 그 밖의 제어/보이지 않는 글자만 뺀다. 앞뒤 공백을 떼고 1~4,000자가 아니면 null */
export function cleanPromptBody(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const b = stripLineEndBlanks(value.normalize('NFC').replace(/\r\n?/g, '\n'), { lineEnds: 'newline', blank: (c) => /\s/.test(c) }).replace(/(?![\n\t])[\p{Cc}\p{Cf}]/gu, '').trim();
  return b.length >= 1 && b.length <= SAVED_PROMPT_BODY_MAX ? b : null;
}

/** 입력창에 넣기 — 비었으면 그대로, 적어 둔 글이 있으면 줄을 바꿔 뒤에 붙인다 */
export function insertPrompt(current: string, body: string): string {
  return current.trim() ? `${current.trimEnd()}\n${body}` : body;
}
