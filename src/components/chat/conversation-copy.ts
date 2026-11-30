// src/components/chat/conversation-copy.ts
// 대화 전체 복사(2026-11-30) — 보고·인계에 대화를 옮기려면 질문과 답을 하나씩 골라 복사해야 했다(답변 복사는
// 답 하나만, 공개 링크는 기관 밖으로 열리는 길이라 막혀 있기도 하다). 대화의 질문·답·참고 자료를 한 마크다운으로
// 엮어 답변 복사와 같은 길(`copyAnswer` — 서식 글 + 기호를 뗀 글)로 클립보드에 넣는다. 화면 공용 순수 함수
import { dayDivider, messageTime } from '@/lib/chat-time';
import { sourceLocationLabel, sourceNumber, sourceTitleLabel, type SourceLocationInput, type SourceTitleInput } from './source-label';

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

export const CONVERSATION_COPIED_TEXT = '대화 전체를 복사했습니다.';
