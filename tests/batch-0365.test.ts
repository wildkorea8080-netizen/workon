// tests/batch-0365.test.ts
// 대화 전체 복사(2026-11-30) — 질문·답·참고 자료를 한 마크다운으로 엮어 답변 복사와 같은 길로
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { conversationMarkdown } from '@/components/chat/conversation-copy';
import { answerCopy } from '@/lib/answer-copy';

const src = { documentTitle: '여비 규정.pdf', page: 12, chunkIndex: 0, n: 1 };

describe('엮은 글', () => {
  it('질문(물은 때)·답·참고 자료 순서', () => {
    const md = conversationMarkdown([
      { role: 'user', content: '국외 출장 일비는?', createdAt: '2026-11-30T05:07:00Z' },
      { role: 'assistant', content: '일비는 **하루 3만 원**입니다[1].', sources: [src], links: [{ title: '국가법령정보', url: 'https://law.go.kr/x' }] },
    ]);
    expect(md).toContain('### 질문 · 2026년 11월 30일 (월) 14:07');
    expect(md.indexOf('### 질문')).toBeLessThan(md.indexOf('### 답변'));
    expect(md).toContain('- [1] 여비 규정.pdf · p.12');
    expect(md).toContain('- 국가법령정보: https://law.go.kr/x');
    const { html, text } = answerCopy(md);
    expect(html).toContain('<strong>하루 3만 원</strong>');
    expect(text).not.toContain('**');
  });
  it('오류·거절만 남은 답과 빈 메시지는 빼고, http(s)가 아닌 링크는 싣지 않는다', () => {
    const md = conversationMarkdown([
      { role: 'user', content: '질문' },
      { role: 'assistant', content: '네트워크 오류', error: '오류' },
      { role: 'assistant', content: '안내', refusal: true },
      { role: 'assistant', content: '  ' },
      { role: 'assistant', content: '답', links: [{ title: 'x', url: 'javascript:alert(1)' }] },
    ]);
    expect(md).not.toContain('네트워크 오류');
    expect(md).not.toContain('안내');
    expect(md).not.toContain('javascript:');
    expect(md.match(/### 답변/g)?.length).toBe(1);
  });
  it('직원이 친 질문의 줄 머리 기호는 제목·목록으로 바뀌지 않는다', () => {
    const { text } = answerCopy(conversationMarkdown([{ role: 'user', content: '# 제목 아님\n1. 그대로' }]));
    expect(text).toContain('# 제목 아님');
    expect(text).toContain('1. 그대로');
  });
  it('근거로 고쳐 쓴 답이 있으면 함께', () => {
    const md = conversationMarkdown([{ role: 'assistant', content: '원래 답', revision: { text: '고친 답' } }]);
    expect(md).toContain('#### 근거로 고쳐 쓴 답\n\n고친 답');
  });
});

describe('대화 화면', () => {
  const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('복사 단추가 답변 복사와 같은 길로 넣고 결과를 알린다', () => {
    expect(chat).toMatch(/const ok = await copyAnswer\(conversationMarkdown\(messages\)\);\s*setCopyAllNote\(ok \? CONVERSATION_COPIED_TEXT : COPY_FAILED_TEXT\);/);
    expect(chat).toContain('대화 전체 복사');
    expect(chat).toMatch(/useEffect\(\(\) => \{ setCopyAllNote\(null\); \}, \[conversationId\]\);/);
  });
});
