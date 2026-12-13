// tests/batch-0419.test.ts
// 입력형 앱 중간 단계의 출력 상한(2026-12-13) — 지시는 '결과는 3,000자 이내'인데 상한이 1,400토큰이라, 한글(글자 하나가 대개 토큰
// 하나)로 1,450자쯤에서 잘렸고 잘린 결과는 쓰지 않고 멈췄다. 기본 앱 '정보공개 청구 검토'가 실제 모델로 두 번 모두
// '단계 결과가 비었거나 처리 길이 상한을 초과했습니다'로 멈췄다(과업지시서 초안도 1,290토큰 — 상한 바로 아래). 긴 첨부 추리기도 같았다.
import { describe, expect, it, vi } from 'vitest';
import { APP_INTERMEDIATE_TOKENS, APP_REPEAT_ITEM_CHARS, runAppIntermediateSteps, stageSystem, type AppStepRecord } from '@/lib/apps/pipeline';
import { APP_DIGEST_TOKENS } from '@/lib/apps/long-input';
import { APP_REPEAT_MAX, type AppStep } from '@/lib/apps/definition';
import { RESERVATION_STEP_OUTPUT_TOKENS } from '@/lib/usage-reservation';

const korean = (n: number) => '가'.repeat(n);

describe('중간 단계 출력 상한이 지시한 글자 수를 담는다', () => {
  it('3,000자(한글은 대개 3,000토큰)보다 넉넉하다 — 중간 단계·추리기·사용량 예약이 같은 값', () => {
    expect(APP_INTERMEDIATE_TOKENS).toBeGreaterThan(3000);
    expect(APP_DIGEST_TOKENS).toBe(APP_INTERMEDIATE_TOKENS);
    expect(RESERVATION_STEP_OUTPUT_TOKENS).toBe(APP_INTERMEDIATE_TOKENS);
    expect(stageSystem('역할', { name: '검토', instruction: '검토하세요.' }, false)).toContain('결과는 3,000자 이내로');
  });

  it('2,000자 한글 결과(예전 상한 1,400토큰을 넘던 것)를 받아 다음 단계로 넘긴다', async () => {
    const steps: AppStep[] = [{ name: '공개 여부 검토', instruction: '검토하세요.' }, { name: '통지문', instruction: '쓰세요.' }];
    const records: AppStepRecord[] = steps.map((s) => ({ name: s.name, status: 'pending' }));
    const complete = vi.fn(async (req: { maxTokens?: number }) => {
      expect(req.maxTokens).toBe(APP_INTERMEDIATE_TOKENS);
      return { text: korean(2000), usage: { model: 'm', input_tokens: 10, output_tokens: 2000 } };
    });
    await runAppIntermediateSteps({
      steps, records, model: 'm', system: '역할', messages: [{ role: 'user', content: '청구 내용' }],
      usage: { model: 'm', input_tokens: 0, output_tokens: 0 }, complete: complete as never, guard: async () => {}, update: () => {},
    });
    expect(records[0].status).toBe('completed');
    expect(records[0].output).toBe(korean(2000));
  });

  it('반복 단계는 한 줄을 1,200자로 — 8줄을 이어 붙여도 반복 결과 상한(12,000자) 안', async () => {
    expect(APP_REPEAT_ITEM_CHARS * APP_REPEAT_MAX).toBeLessThan(12000);
    const steps: AppStep[] = [{ name: '질의별', instruction: '답하세요.', repeat: { field: 'questions' } }, { name: '정리', instruction: '정리하세요.' }];
    const records: AppStepRecord[] = steps.map((s) => ({ name: s.name, status: 'pending' }));
    const systems: string[] = [];
    const complete = vi.fn(async (req: { system: string }) => { systems.push(req.system); return { text: '답', usage: { model: 'm', input_tokens: 1, output_tokens: 1 } }; });
    await runAppIntermediateSteps({
      steps, records, model: 'm', system: '역할', inputs: { questions: '첫 질의\n둘째 질의' }, messages: [{ role: 'user', content: '질의' }],
      usage: { model: 'm', input_tokens: 0, output_tokens: 0 }, complete: complete as never, guard: async () => {}, update: () => {},
    });
    expect(systems).toHaveLength(2);
    for (const s of systems) { expect(s).toContain('결과는 1,200자 이내로'); expect(s).not.toContain('3,000자'); }
  });
});
