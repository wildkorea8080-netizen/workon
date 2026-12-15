// 긴 공백·빈 줄에서 느려지던 정규식(2026-12-15) — 정규식 440개를 긴 글로 재 보니 대화 입력 필터의 주소 규칙이
// '서울시강남구'를 이어 붙인 20,000자 질문 하나에 53초, 도구 뒤 문단 띄우기의 /\n\s*\n\s*$/ 가 빈 줄 4,000개에 17초,
// 업무 칸 다듬기의 /[ \t]+$/gm 이 공백 40,000자에 5초였다. 그동안 서버 한 인스턴스의 다른 요청이 멈춘다.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: { from: () => ({ select: () => ({ in: () => ({ eq: async () => ({ data: [], error: null }) }), eq: () => ({ eq: async () => ({ data: [], error: null }) }) }) }) } }));
vi.mock('@/lib/logger', () => ({ logSystem: vi.fn(async () => undefined) }));
vi.mock('@/lib/security-log', () => ({ logSecurityEvent: vi.fn(async () => undefined) }));

import { stripLineEndBlanks, trailingNewlines } from '@/lib/text-trim';
import { filterUserInput } from '@/lib/filter';
import { toolTextSeparator } from '@/lib/assistant/stream';
import { cleanFieldValue } from '@/lib/work/documents/fields';
import { quoteBlock } from '@/lib/chat-quote';
import { cleanPromptBody } from '@/lib/saved-prompts-spec';

const fast = async (f: () => unknown, ms = 300) => {
  const t = Date.now();
  await f();
  expect(Date.now() - t).toBeLessThan(ms);
};

describe('한 번 훑기 — 정규식과 같은 결과', () => {
  const samples = ['', 'a', 'a  ', 'a \t\nb  \n  c\t', '  \n\n  ', 'x\r\n  y \r', 'a \u2028b ', '줄 끝 \n\t\n가 나 '];
  it('stripLineEndBlanks 기본 = /[ \\t]+$/gm', () => {
    for (const s of samples) expect(stripLineEndBlanks(s)).toBe(s.replace(/[ \t]+$/gm, ''));
  });
  it("lineEnds 'newline' = /[ \\t]+\\n/g", () => {
    for (const s of samples) expect(stripLineEndBlanks(s, { lineEnds: 'newline' })).toBe(s.replace(/[ \t]+\n/g, '\n'));
  });
  it('blank 바꾸기 = /[^\\S\\n]*\\n/g', () => {
    for (const s of [...samples, 'a\u00a0\u3000\nb']) expect(stripLineEndBlanks(s, { lineEnds: 'newline', blank: (c) => /\s/.test(c) })).toBe(s.replace(/[^\S\n]*\n/g, '\n'));
  });
  it('trailingNewlines = 끝 공백 안 줄바꿈 수', () => {
    for (const s of samples) {
      const n = trailingNewlines(s);
      expect(n >= 2).toBe(/\n\s*\n\s*$/.test(s));
      expect(n >= 1).toBe(/\n\s*$/.test(s));
    }
  });
});

describe('긴 공백에서도 빠르다', () => {
  it('입력 필터 — 주소 규칙(이름 10자까지)', async () => {
    await fast(() => filterUserInput('d', 'a' + '서울시강남구'.repeat(3400)));
    expect((await filterUserInput('d', 'a서울시 강남구 역삼동 123')).isValid).toBe(false); // 예전에 잡던 꼴은 그대로
  });
  it('도구 뒤 문단 띄우기·업무 칸·인용·자주 쓰는 문구', async () => {
    await fast(() => toolTextSeparator('a' + '\n'.repeat(50_000) + '!'));
    expect(toolTextSeparator('글\n\n')).toBe('');
    expect(toolTextSeparator('글\n')).toBe('\n');
    expect(toolTextSeparator('글')).toBe('\n\n');
    await fast(() => cleanFieldValue('a' + ' '.repeat(200_000) + '!'));
    await fast(() => quoteBlock('a' + ' '.repeat(200_000) + '!'));
    await fast(() => cleanPromptBody('a' + ' '.repeat(200_000) + '!'));
  });
  it('느린 꼴이 다시 들어오지 않는다', () => {
    const files = ['src/lib/assistant/stream.ts', 'src/lib/apps/app-web-lookup.ts', 'src/lib/work/documents/fields.ts', 'src/lib/hwp.ts', 'src/lib/attachments/tables-docx.ts', 'src/lib/chat-quote.ts', 'src/lib/saved-prompts-spec.ts'];
    for (const f of files) {
      const src = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
      expect(src, f).not.toMatch(/\\n\\s\*\\n\\s\*\$\/|\[ \\t\]\+\$\/gm|\[ \\t\]\+\\n\/g|\[\^\\S\\n\]\*\\n/);
    }
    expect(readFileSync('src/lib/filter.ts', 'utf8')).not.toMatch(/\[가-힣\]\+시/);
  });
});
