// tests/batch-0356.test.ts
// 대화 화면에 파일 끌어 놓기·화면 캡처 붙여 넣기(2026-11-29) — 첨부 단추와 같은 길로
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { hasDraggedFiles, pastedFiles } from '@/lib/chat-drop';

const png = new File([new Uint8Array([1, 2, 3])], 'image.png', { type: 'image/png' });
const clip = (text: string, files: File[]) => ({ getData: (t: string) => (t === 'text/plain' ? text : ''), files });

describe('끌어 놓기 판정', () => {
  it('파일을 끌 때만 — 글·링크는 그대로', () => {
    expect(hasDraggedFiles(['Files'])).toBe(true);
    expect(hasDraggedFiles(['text/plain', 'Files'])).toBe(true);
    expect(hasDraggedFiles(['text/plain', 'text/uri-list'])).toBe(false);
    expect(hasDraggedFiles(undefined)).toBe(false);
  });
});

describe('붙여 넣기', () => {
  it('화면 캡처(글 없는 그림)는 첨부로', () => {
    expect(pastedFiles(clip('', [png]))).toEqual([png]);
  });
  it('엑셀·워드에서 복사한 칸(글 + 그 모습의 그림)은 글로 — 첨부하지 않는다', () => {
    expect(pastedFiles(clip('사업\t2025\n시설 보수\t800', [png]))).toEqual([]);
  });
  it('글만이면 아무것도 붙이지 않는다', () => {
    expect(pastedFiles(clip('안녕하세요', []))).toEqual([]);
    expect(pastedFiles(null)).toEqual([]);
    expect(pastedFiles({ getData: () => { throw new Error('denied'); }, files: [png] })).toEqual([png]);
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('화면 전체가 파일을 받고, 첨부 단추와 같은 길(handlePicked)로 보낸다', () => {
    // 2026-12-24: 근거 창이 열리면 오른쪽 여백을 두느라 클래스가 템플릿 글이 됐다 — 바깥 틀이 놓기를 받는 것은 그대로
    expect(src).toMatch(/<div className=\{`relative flex flex-col h-full [^`]*`\} \{\.\.\.dropHandlers\}>/);
    expect(src).toMatch(/const attachFromOutside = [\s\S]{0,400}handlePicked\(files\)/);
  });
  it('답을 받는 동안·받지 않는 비서는 막고 알린다', () => {
    expect(src).toMatch(/if \(isLoading \|\| preparingImages\) \{ setImageError\(ATTACH_BUSY_TEXT\); return; \}/);
    expect(src).toMatch(/이 비서는 파일·사진을 받지 않습니다/);
  });
  it('입력창 붙여 넣기는 파일이 있을 때만 기본 동작을 막는다', () => {
    expect(src).toMatch(/const files = pastedFiles\(e\.clipboardData\);\s*if \(files\.length === 0\) return;\s*e\.preventDefault\(\);/);
  });
});
