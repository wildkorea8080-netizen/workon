// tests/batch-0369.test.ts
// 찾은 자리로 가기(2026-11-30) — 대화 목록 찾기 결과로 연 대화는 찾기 글이 든 메시지로 내려가 잠깐 표시한다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { findJumpTarget, JUMP_MAX_AGE_MS, jumpDomId, setPendingJump, takePendingJump } from '@/lib/chat-jump';

describe('넘겨 두기', () => {
  it('그 대화를 열 때 한 번만 꺼낸다', () => {
    setPendingJump('c1', '  출장 여비 ', 1000);
    expect(takePendingJump('c2', 1000)).toBeNull();
    expect(takePendingJump('c1', 1000)).toBeNull(); // 다른 대화를 열면 버린다
    setPendingJump('c1', '출장 여비', 1000);
    expect(takePendingJump('c1', 2000)).toBe('출장 여비');
    expect(takePendingJump('c1', 2000)).toBeNull();
  });
  it('오래됐거나 빈 글이면 가지 않는다', () => {
    setPendingJump('c1', '여비', 0);
    expect(takePendingJump('c1', JUMP_MAX_AGE_MS + 1)).toBeNull();
    setPendingJump('c1', '   ', 0);
    expect(takePendingJump('c1', 0)).toBeNull();
  });
});

describe('findJumpTarget', () => {
  const msgs = [
    { id: 'm1', content: '국내 출장 여비는?' },
    { id: 'm2', content: '여비 규정 제5조에 따라…' },
    { id: 'm3', content: 'Overtime 수당' },
  ];
  it('가장 최근에 든 메시지, 대소문자는 가리지 않는다', () => {
    expect(findJumpTarget(msgs, '여비')).toBe('m2');
    expect(findJumpTarget(msgs, 'overtime')).toBe('m3');
    expect(findJumpTarget(msgs, '없는 말')).toBeNull();
    expect(findJumpTarget(msgs, ' ')).toBeNull();
  });
  it('칸 id', () => {
    expect(jumpDomId('m1')).toBe('msg-m1');
  });
});

describe('잇기', () => {
  const chat = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  const side = readFileSync('src/components/layout/Sidebar.tsx', 'utf8');
  it('목록은 내용에서 찾은 대화만 넘겨 둔다', () => {
    expect(side).toContain('if (c.snippet) setPendingJump(c.id, searchTerm);');
  });
  it('대화 화면은 읽은 뒤 꺼내 맨 아래로 따라가지 않고 그 칸으로 간다', () => {
    expect(chat).toContain('const jumpQuery = takePendingJump(conversationId);');
    expect(chat).toMatch(/if \(target\) \{\s*followRef\.current = false;\s*setJumpTarget\(target\);/);
    expect(chat).toContain('id={jumpDomId(msg.id)}');
    expect(chat).toContain("el.scrollIntoView({ block: 'center', behavior: 'auto' });");
  });
});
