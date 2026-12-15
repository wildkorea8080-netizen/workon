// src/lib/answer-stream.ts
// 로그인 없는 창(시민 상담 0136·직원 바로 묻기 0143)이 함께 쓰는 답 생성 — 모델 한 번을 흘려 받고 끊김을 밝힌다.
// 숫자 확인·요일 맞대기·기록은 부르는 쪽이 한다(창마다 기록 꼴이 다르다).
import type { LlmRequest, LlmStreamEvent, LlmUsage } from '@/lib/llm/types';

export type GroundedAnswerEvent =
  | { type: 'delta'; text: string }
  | { type: 'end'; text: string; usage: LlmUsage | null; cut: boolean }
  | { type: 'fail'; text: string };

export async function* streamGroundedAnswer(run: {
  system: string;
  question: string;
  model: string;
  maxTokens: number;
  /** 출력 상한에 닿아 끊겼을 때 답 끝에 붙이는 안내 */
  cutNotice: string;
  stream: (req: LlmRequest) => AsyncGenerator<LlmStreamEvent>;
}): AsyncGenerator<GroundedAnswerEvent> {
  let text = '';
  let usage: LlmUsage | null = null;
  let cut = false;
  try {
    for await (const ev of run.stream({ model: run.model, system: run.system, messages: [{ role: 'user', content: run.question }], maxTokens: run.maxTokens })) {
      if (ev.type === 'text') {
        text += ev.text;
        yield { type: 'delta', text: ev.text };
      } else if (ev.type === 'done') {
        usage = ev.usage;
        cut = ev.stopReason === 'max_tokens';
      }
    }
    // 출력 상한에 닿아 끊긴 답은 끊겼다고 밝힌다(2026-12-14) — 잘린 문장이 다 된 답처럼 가지 않게
    if (cut) {
      const notice = `\n\n${run.cutNotice}`;
      text += notice;
      yield { type: 'delta', text: notice };
    }
  } catch {
    yield { type: 'fail', text };
    return;
  }
  yield { type: 'end', text, usage, cut };
}
