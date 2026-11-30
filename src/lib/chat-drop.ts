// src/lib/chat-drop.ts
// 대화 화면에 파일 끌어 놓기·붙여 넣기(2026-11-29) — 탐색기에서 끌어 오거나 화면 캡처를 Ctrl+V로 붙이면 첨부 단추로 고른 것과 같이 붙인다.
// 화면 공용 잎 파일

type TypesLike = ArrayLike<string> | readonly string[] | null | undefined;

/** 끌고 있는 것이 파일인가 — 글·링크를 끌 때는 막지 않는다(입력창에 글을 끌어 넣는 기본 동작 그대로) */
export function hasDraggedFiles(types: TypesLike): boolean {
  if (!types) return false;
  for (let i = 0; i < types.length; i += 1) if (types[i] === 'Files') return true;
  return false;
}

type PasteLike = { getData: (type: string) => string; files?: ArrayLike<File> | null };

/**
 * 붙여 넣은 것 중 첨부로 붙일 파일. 글이 함께 있으면 붙이지 않는다 — 엑셀·워드에서 칸·글을 복사하면
 * 글과 함께 그 모습을 그린 그림도 클립보드에 실려, 그림을 붙이면 직원이 붙인 표가 글 대신 사진이 된다
 */
export function pastedFiles(data: PasteLike | null | undefined): File[] {
  if (!data) return [];
  let text = '';
  try { text = data.getData('text/plain') ?? ''; } catch { text = ''; }
  if (text.trim() !== '') return [];
  return Array.from(data.files ?? []);
}

export const ATTACH_BUSY_TEXT = '답을 받는 동안에는 파일을 붙일 수 없습니다.';
