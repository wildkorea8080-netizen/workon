// 긴 첨부 추리기가 상한에 닿으면 한 번 더 짧게(2026-12-13) — 사업 240건 목록 같은 빽빽한 첨부는 조각마다 3,200토큰에 닿아 실행 전체가 멈췄다
import { describe, expect, it, vi } from 'vitest';
import { APP_DIGEST_ATTEMPTS, APP_DIGEST_SHORTER, APP_DIGEST_TOKENS, digestPieces, digestSystem, reduceSystem } from '@/lib/apps/long-input';
import { RESERVATION_DIGEST_ATTEMPTS, estimateRunCostKrw } from '@/lib/usage-reservation';
import type { LlmCompletion, LlmRequest } from '@/lib/llm';

describe('긴 첨부 추리기', () => {
  it('지시가 넘칠 때 고르는 법을 이른다', () => {
    expect(digestSystem('S', 0, 2)).toContain("뺀 것은 '그 밖 ○건(무엇) 생략'");
    expect(reduceSystem('S', 0, 2)).toContain("뺀 것은 '그 밖 ○건(무엇) 생략'");
  });
  it('상한에 닿은 조각은 짧게 한 번 더 — 쓴 토큰은 둘 다 남는다', async () => {
    const usage = { model: 'm', input_tokens: 0, output_tokens: 0 };
    const systems: string[] = [];
    let n = 0;
    const complete = vi.fn(async (req: LlmRequest): Promise<LlmCompletion> => {
      systems.push(req.system ?? '');
      return n++ === 0
        ? { text: '아주 긴 추림', usage: { model: 'm', input_tokens: 100, output_tokens: APP_DIGEST_TOKENS } }
        : { text: '업무에 중요한 것만. 그 밖 200건 생략', usage: { model: 'm', input_tokens: 100, output_tokens: 300 } };
    });
    const out = await digestPieces({ pieces: ['조각'], chars: 30_000, model: 'm', system: '앱', usage, complete: complete as never, guard: async () => {}, update: () => {} });
    expect(out).toContain('그 밖 200건 생략');
    expect(complete).toHaveBeenCalledTimes(2);
    expect(systems[0]).not.toContain(APP_DIGEST_SHORTER.trim());
    expect(systems[1]).toContain('2,000자 안으로');
    expect(usage).toMatchObject({ input_tokens: 200, output_tokens: APP_DIGEST_TOKENS + 300 });
  });
  it('사용량 예약도 다시 추리기까지 넉넉히', () => {
    expect(RESERVATION_DIGEST_ATTEMPTS).toBe(APP_DIGEST_ATTEMPTS);
    const one = estimateRunCostKrw({ modelId: 'claude-sonnet-4-6', calls: 1, baseChars: 1000, digest: { pieces: 2, chars: 40_000 } });
    const none = estimateRunCostKrw({ modelId: 'claude-sonnet-4-6', calls: 1, baseChars: 1000 });
    expect(one).toBeGreaterThan(none);
  });
});

describe('프롬프트 다듬기 출력 상한', () => {
  it('1,024토큰 — 512는 실제 다듬은 지시문(376~400토큰)에 여유가 적어 잘린 글이 비서 지시로 저장될 수 있었다', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/app/api/enhance-prompt/route.ts', 'utf8')).toContain('maxTokens: 1024');
  });
});
