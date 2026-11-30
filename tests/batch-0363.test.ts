// tests/batch-0363.test.ts
// '맨 아래로' 단추(2026-11-30) — 위로 올려 읽는 동안 맨 아래(받고 있는 답)로 돌아가는 길
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { jumpLabel } from '@/components/chat/scroll-follow';

describe('단추 글', () => {
  it('답을 받는 중이면 이어 보기, 아니면 맨 아래로', () => {
    expect(jumpLabel(true)).toBe('↓ 답 이어 보기');
    expect(jumpLabel(false)).toBe('↓ 맨 아래로');
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('스크롤할 때 맨 아래에서 떨어졌는지 기억한다', () => {
    expect(src).toMatch(/const near = isNearBottom\(e\.currentTarget\);\s*followRef\.current = near;\s*setAwayFromBottom\(!near\);/);
  });
  it('떨어져 있고 메시지가 있을 때만 보이고, 누르면 다시 따라간다', () => {
    expect(src).toMatch(/\{awayFromBottom && messages\.length > 0 && !loadingConv && \(/);
    expect(src).toMatch(/onClick=\{\(\) => \{ followBottom\(\); messagesEndRef\.current\?\.scrollIntoView\(\{ behavior: 'smooth' \}\); \}\}/);
  });
  it('따라가기를 다시 켜는 곳(새 질문·다른 대화)은 단추도 숨긴다', () => {
    expect(src.match(/followRef\.current = true;/g)?.length).toBe(1);
    expect(src.match(/followBottom\(\);/g)?.length).toBeGreaterThanOrEqual(5);
    expect(src).toMatch(/function followBottom\(\) \{\s*followRef\.current = true;\s*setAwayFromBottom\(false\);/);
  });
});
