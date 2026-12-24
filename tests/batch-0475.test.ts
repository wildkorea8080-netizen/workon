import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { homeGreeting } from '@/components/work/home-greeting';
import { chatToolChips } from '@/lib/chat-tools';
import { batchProgress } from '@/lib/apps/batch-progress';

/**
 * 2026-12-25 — 2차 묶음 검토에서 찾은 것.
 * ① '내 정보' 저장(PUT /api/my/profile)의 "본인 행만" 조건이 2026-12-12부터 줄 끝 주석 안에 들어가 있었다
 *    (`.update({...}) // 주석.eq('id', …)`) — 조건 없는 update라 DB가 거절해 직위·연락처 저장이 늘 실패했다.
 * ② 도구 칸을 접으면 '지침 ✓'(모든 질문에 지침이 붙는다는 표시)가 사라졌다.
 * ③ 접을 때 칸을 없애 적던 글을 잃고 펼 때마다 태그를 다시 읽었다 — 없애지 않고 가린다.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe('① 줄 끝 주석이 쿼리 사슬을 삼키지 않는다', () => {
  it('내 정보 저장은 본인 행에만 건다', () => {
    const src = readFileSync('src/app/api/my/profile/route.ts', 'utf8').replace(/\/\/[^\n]*/g, '');
    expect(src).toMatch(/\.update\(\{[^}]*\}\)\s*\.eq\('id', session\.user\.id\)\s*\.is\('deleted_at', null\)/);
  });
  it('src 어디에도 `) // … .eq(` 꼴이 없다(주석 뒤에 붙은 조건은 실행되지 않는다)', () => {
    const bad: string[] = [];
    for (const file of walk('src')) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/\)\s*\/\/.*\.(eq|neq|is|in|match|or|gte|lte|select|single|maybeSingle|order|limit)\(/.test(line)) bad.push(`${file}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});

describe('② 접혀 있어도 지침이 붙는다는 것은 보인다', () => {
  it('표시 — 지침이 있으면 한 줄', () => {
    expect(chatToolChips([], '', true)).toEqual([{ kind: 'instructions', text: '내 답변 지침 적용 중' }]);
    expect(chatToolChips(['예산'], '2025-01-01', true).map((c) => c.kind)).toEqual(['tags', 'basis', 'instructions']);
    expect(chatToolChips([], '', false)).toEqual([]);
  });
  it('지침 단추가 저장 여부를 알리고 대화 화면이 받는다', () => {
    expect(readFileSync('src/components/chat/ChatInstructionsButton.tsx', 'utf8')).toMatch(/onActiveChange\?\.\(active\)/);
    expect(readFileSync('src/components/chat/ChatInterface.tsx', 'utf8')).toContain('<ChatInstructionsButton onActiveChange={setInstructionsActive} />');
  });
});

describe('③ 도구 칸은 접어도 없애지 않는다', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('가릴 뿐 — 적던 글·읽어 둔 태그가 남고 aria-controls가 가리키는 칸이 늘 있다', () => {
    expect(src).not.toContain('{toolsOpen && (');
    expect(src).toMatch(/id="chat-tools" role="group" aria-label="도구" hidden=\{!toolsOpen\}/);
  });
  it('도구 단추는 고른 수를 읽는 장치에 말로 알린다', () => {
    expect(src).toMatch(/aria-label=\{toolChips\.length > 0 \? `도구 — 고른 것 \$\{toolChips\.length\}개` : '도구'\}/);
  });
});

describe('그 밖', () => {
  it('이름 끝의 "님"도 겹치지 않는다', () => {
    expect(homeGreeting('홍길동님', null)).toBe('홍길동님, 오늘 어떤 업무를 처리하시겠어요?');
  });
  it('다 끝난 일괄 실행의 막대는 꽉 찬다(내림으로 1% 틈이 남지 않게)', () => {
    const p = batchProgress({ total: 3, done: 1, failed: 1, skipped: 1 });
    expect(p.done + p.failed + p.skipped).toBe(100);
    const q = batchProgress({ total: 7, done: 7, failed: 0, skipped: 0 });
    expect(q.done).toBe(100);
    expect(batchProgress({ total: 10, done: 3, failed: 1, skipped: 0 })).toMatchObject({ done: 30, failed: 10, skipped: 0 });
  });
});
