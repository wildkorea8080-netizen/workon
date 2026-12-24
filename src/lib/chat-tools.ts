/**
 * 대화 입력창 '도구'(2026-12-25) — 문서 좁히기·적용 기준일·지난 파일·문구·지침을 단추 하나로 모았다.
 * 접혀 있어도 고른 것(태그·기준일)은 입력창 위에 남긴다 — 고른 채 잊고 물으면 답이 좁혀진 까닭을 모른다. 잎 파일.
 */
export type ChatToolChip = { kind: 'tags' | 'basis'; text: string };

export function chatToolChips(docTags: readonly string[], basisDate: string): ChatToolChip[] {
  const chips: ChatToolChip[] = [];
  if (docTags.length > 0) chips.push({ kind: 'tags', text: `문서 좁히기: ${docTags.join(' · ')}` });
  if (basisDate) chips.push({ kind: 'basis', text: `적용 기준일 ${basisDate}` });
  return chips;
}
