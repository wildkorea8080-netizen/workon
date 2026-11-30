// tests/batch-0370.test.ts
// 긴 글을 파일로 붙이기(2026-12-01) — 상한을 넘은 입력창 글을 TXT 첨부로 바꾼다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { PASTE_AS_FILE_LABEL, pastedTextFile } from '@/lib/chat-limits';
import { attachmentExtension } from '@/lib/attachments/limits';

describe('pastedTextFile', () => {
  it('앞뒤 공백을 떼고, 이름에 글자 수를 단 TXT', () => {
    const f = pastedTextFile(`  ${'가'.repeat(25000)}\n`);
    expect(f.body).toHaveLength(25000);
    expect(f.name).toBe('붙여 넣은 글(25,000자).txt');
    expect(f.type).toBe('text/plain');
  });
  it('첨부로 받는 형식이고, 이름에 첨부가 지우는 글자([ ])가 없다', () => {
    expect(attachmentExtension(pastedTextFile('가').name)).toBe('txt');
    expect(pastedTextFile('가나다').name).not.toMatch(/[[\]]/);
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('상한을 넘고 파일을 받는 비서일 때만 단추를 보이고, 첨부 단추와 같은 길로 붙인 뒤 입력창을 비운다', () => {
    expect(src).toContain('{questionTooLong && canAttachFiles && (');
    expect(src).toContain('{PASTE_AS_FILE_LABEL}');
    expect(src).toMatch(/const pasteAsFile = \(\) => \{[\s\S]{0,200}attachFromOutside\(\[new File\(\[f\.body\], f\.name, \{ type: f\.type \}\)\]\);\s*setInputMessage\(''\);/);
    expect(PASTE_AS_FILE_LABEL).toBe('글을 파일로 붙이기');
  });
});
