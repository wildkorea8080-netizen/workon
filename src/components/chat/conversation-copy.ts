// src/components/chat/conversation-copy.ts
// 대화 전체 복사(2026-11-30) — 보고·인계에 대화를 옮기려면 질문과 답을 하나씩 골라 복사해야 했다(답변 복사는
// 답 하나만, 공개 링크는 기관 밖으로 열리는 길이라 막혀 있기도 하다). 대화의 질문·답·참고 자료를 한 마크다운으로
// 엮어 답변 복사와 같은 길(`copyAnswer` — 서식 글 + 기호를 뗀 글)로 클립보드에 넣는다. 화면 공용 순수 함수
import { dayDivider, messageTime } from '@/lib/chat-time';
import { CITE_HREF_PREFIX, linkCitations, sourceLocationLabel, sourceNumber, sourceTitleLabel, type SourceLocationInput, type SourceTitleInput } from './source-label';

export type CopyableMessage = {
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
  error?: string;
  refusal?: unknown;
  sources?: (SourceTitleInput & SourceLocationInput & { n?: number })[];
  links?: { title: string; url: string }[];
  /** 근거로 고쳐 쓴 답(다 된 것만 — `readRevision`) */
  revision?: { text: string } | null;
};

function askedLabel(at: string | undefined): string {
  const day = dayDivider(undefined, at);
  const time = messageTime(at);
  return day && time ? ` · ${day} ${time}` : '';
}

/** 질문 글은 직원이 친 그대로 — 줄 머리의 마크다운 기호(#·>·-·1.)가 제목·목록으로 바뀌지 않게 막는다 */
function plainQuestion(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/^(\s*)([#>*+-])/, '$1\\$2').replace(/^(\s*\d+)([.)])/, '$1\\$2'))
    .join('\n');
}

/** 복사할 마크다운. 오류·거절만 남은 답, 빈 메시지는 뺀다. 고쳐 쓴 답(다 된 것)이 있으면 그것도 */
export function conversationMarkdown(messages: CopyableMessage[]): string {
  const parts: string[] = [];
  for (const m of messages) {
    const content = m.content.trim();
    if (m.role === 'user') {
      if (!content) continue;
      parts.push(`### 질문${askedLabel(m.createdAt)}\n\n${plainQuestion(content)}`);
      continue;
    }
    if (!content || m.refusal || m.error) continue;
    let block = `### 답변\n\n${content}`;
    if (m.revision?.text?.trim()) block += `\n\n#### 근거로 고쳐 쓴 답\n\n${m.revision.text.trim()}`;
    const refs = (m.sources ?? []).map((s) => `- [${sourceNumber(s)}] ${sourceTitleLabel(s)} · ${sourceLocationLabel(s)}`);
    const links = (m.links ?? []).filter((l) => /^https?:\/\//i.test(l.url)).map((l) => `- ${l.title}: ${l.url}`);
    if (refs.length || links.length) block += `\n\n**참고 자료**\n\n${[...refs, ...links].join('\n')}`;
    parts.push(block);
  }
  return parts.join('\n\n');
}

type CopySource = SourceTitleInput & SourceLocationInput & { n?: number };

/** 답 글에서 실제로 인용한 출처 번호(출처에 있는 것만, 코드 안은 빼고 — 화면의 [n] 단추와 같은 규칙), 처음 나온 순 */
export function citedNumbers(content: string, sources: CopySource[]): number[] {
  const valid = new Set(sources.map((s) => sourceNumber(s)));
  if (valid.size === 0) return [];
  const linked = linkCitations(content, valid);
  const found: number[] = [];
  const marker = `(${CITE_HREF_PREFIX}`;
  let at = linked.indexOf(marker);
  while (at >= 0) {
    const n = parseInt(linked.slice(at + marker.length), 10);
    if (Number.isInteger(n) && !found.includes(n)) found.push(n);
    at = linked.indexOf(marker, at + marker.length);
  }
  return found;
}

/**
 * 답변 하나 복사(2026-12-01) — 답 글의 [1]·[2]는 근거 번호인데 복사하면 무엇을 가리키는지 사라져, 보고서에 옮긴 뒤 근거
 * 문서를 다시 찾아야 했다. 답이 인용한 번호가 있으면 그 출처만 '참고 자료'로 덧붙인다(인용이 없으면 답 글 그대로 —
 * '○○자 이내' 칸에 붙이는 답에 덧붙지 않게)
 */
export function answerCopyMarkdown(content: string, sources: CopySource[] | undefined): string {
  const list = sources ?? [];
  const cited = citedNumbers(content, list);
  if (cited.length === 0) return content;
  const byNumber = new Map(list.map((s) => [sourceNumber(s), s] as const));
  const refs = cited.map((n) => byNumber.get(n)).filter((s): s is CopySource => Boolean(s))
    .map((s) => `- [${sourceNumber(s)}] ${sourceTitleLabel(s)} · ${sourceLocationLabel(s)}`);
  return `${content.trimEnd()}\n\n**참고 자료**\n\n${refs.join('\n')}`;
}

export const CONVERSATION_COPIED_TEXT = '대화 전체를 복사했습니다.';
