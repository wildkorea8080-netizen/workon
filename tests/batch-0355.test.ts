// tests/batch-0355.test.ts
// 답변 복사(2026-11-29) — 마크다운 기호를 그대로 붙이지 않고, 서식 글(표·굵게)과 기호를 뗀 글 두 벌로 담는다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { answerCopy, copyAnswer } from '@/lib/answer-copy';

const md = [
  '## 2026년 예산 요약',
  '',
  '**총액**은 1,200백만원입니다 [1].',
  '',
  '| 사업 | 2025 | 2026 |',
  '| --- | ---: | ---: |',
  '| 시설 보수 | 800 | 850 |',
  '| 안전 점검 | 400 | 350 |',
  '',
  '1. 첫째',
  '2. 둘째',
  '   - 세부',
].join('\n');

describe('기호를 뗀 글', () => {
  const { text } = answerCopy(md);
  it('제목·굵게 기호가 없다', () => {
    expect(text).not.toMatch(/##|\*\*|\| ---/);
    expect(text).toMatch(/^2026년 예산 요약\n\n총액은 1,200백만원입니다 \[1\]\./);
  });
  it('표는 칸마다 탭 — 엑셀에 붙이면 칸으로', () => {
    expect(text).toContain('사업\t2025\t2026\n시설 보수\t800\t850\n안전 점검\t400\t350');
  });
  it('목록은 번호와 들여쓰기로', () => {
    expect(text).toContain('1. 첫째\n2. 둘째\n  - 세부');
  });
  it('칸 안 탭·줄바꿈이 칸을 밀지 않는다', () => {
    expect(answerCopy('| a | b |\n|---|---|\n| x<br>y | z |').text).toBe('a\tb\nx<br>y\tz');
  });
});

describe('서식 글', () => {
  const { html } = answerCopy(md);
  it('표는 선 있는 진짜 표, 첫 줄은 머리', () => {
    expect(html).toMatch(/<table border="1"[^>]*><tr><th style="[^"]*border:1px solid[^"]*">사업<\/th>/);
    expect(html).toContain('<td style="border:1px solid #999;padding:4px 8px;vertical-align:top">850</td>');
  });
  it('제목·굵게·목록', () => {
    expect(html).toContain('<h2>2026년 예산 요약</h2>');
    expect(html).toContain('<strong>총액</strong>');
    expect(html).toMatch(/<ol><li>첫째<\/li><li>둘째<ul><li>세부<\/li><\/ul><\/li><\/ol>/);
  });
  it('답 속 HTML·스크립트는 글자로, javascript 주소는 링크로 만들지 않는다', () => {
    const { html: h } = answerCopy('<script>alert(1)</script>\n\n[누르기](javascript:alert(1)) [법령](https://law.go.kr/a?b=1&c=2)');
    expect(h).not.toMatch(/<script|href="javascript/i);
    expect(h).toContain('&lt;script&gt;');
    expect(h).toContain('<a href="https://law.go.kr/a?b=1&amp;c=2">법령</a>');
  });
});

describe('클립보드', () => {
  it('두 벌을 한 번에 넣는다', async () => {
    const seen: Record<string, Blob>[] = [];
    class Item { constructor(public items: Record<string, Blob>) { seen.push(items); } }
    const ok = await copyAnswer('**굵게**', { write: async () => {} }, Item as never);
    expect(ok).toBe(true);
    expect(Object.keys(seen[0])).toEqual(['text/html', 'text/plain']);
    expect(await seen[0]['text/plain'].text()).toBe('굵게');
  });
  it('서식 글을 못 넣으면 글만, 그것도 못 하면 false', async () => {
    let wrote = '';
    expect(await copyAnswer('**굵게**', { write: async () => { throw new Error('no'); }, writeText: async (t) => { wrote = t; } }, class {} as never)).toBe(true);
    expect(wrote).toBe('굵게');
    expect(await copyAnswer('a', { writeText: async () => { throw new Error('denied'); } }, undefined)).toBe(false);
    expect(await copyAnswer('a', undefined, undefined)).toBe(false);
  });
  it('말풍선이 이 함수로 복사하고 실패를 알린다', () => {
    const src = readFileSync('src/components/chat/MessageBubble.tsx', 'utf8');
    // 인용한 근거를 덧붙인 글(2026-12-01, `answerCopyMarkdown`)
    expect(src).toMatch(/await copyAnswer\(answerCopyMarkdown\(content, sources\)\)/);
    expect(src).not.toMatch(/clipboard\.writeText\(content\)/);
    expect(src).toMatch(/COPY_FAILED_TEXT/);
  });
});
