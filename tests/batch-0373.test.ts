// tests/batch-0373.test.ts
// 답변 복사에 인용한 근거(2026-12-01) — 답 글의 [n]이 가리키는 출처를 '참고 자료'로 덧붙인다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { answerCopyMarkdown, citedNumbers } from '@/components/chat/conversation-copy';

const sources = [
  { n: 1, chunkIndex: 0, documentTitle: '여비 규정', page: 3 },
  { n: 2, chunkIndex: 1, documentTitle: '복무 규정', page: 7 },
  { n: 3, chunkIndex: 2, documentTitle: '안 쓴 규정' },
] as never[];

describe('citedNumbers', () => {
  it('답이 인용한 번호만, 처음 나온 순·한 번씩 — 출처에 없는 번호·코드 안·이미 링크인 것은 뺀다', () => {
    expect(citedNumbers('일비는 2만 원입니다[2]. 숙박비는 실비[1][2]. 없는 번호[9]. `[3]`', sources)).toEqual([2, 1]);
    expect(citedNumbers('근거 없는 답', sources)).toEqual([]);
    expect(citedNumbers('[1]', [])).toEqual([]);
  });
});

describe('answerCopyMarkdown', () => {
  it('인용한 출처만 참고 자료로 덧붙인다', () => {
    const md = answerCopyMarkdown('일비는 2만 원입니다[2].\n', sources);
    expect(md.startsWith('일비는 2만 원입니다[2].\n\n**참고 자료**\n\n- [2] 복무 규정')).toBe(true);
    expect(md).not.toContain('여비 규정');
    expect(md).not.toContain('안 쓴 규정');
  });
  it('인용이 없으면 답 글 그대로(글자 수 칸에 붙이는 답에 덧붙지 않게)', () => {
    expect(answerCopyMarkdown('그냥 답', sources)).toBe('그냥 답');
    expect(answerCopyMarkdown('그냥 답[1]', undefined)).toBe('그냥 답[1]');
  });
});

describe('답변 말풍선', () => {
  it('복사 단추가 근거를 덧붙인 글을 복사한다', () => {
    const src = readFileSync('src/components/chat/MessageBubble.tsx', 'utf8');
    expect(src).toContain('const ok = await copyAnswer(answerCopyMarkdown(content, sources));');
  });
});
