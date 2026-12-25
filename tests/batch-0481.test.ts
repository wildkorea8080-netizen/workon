import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { CLARIFY_ADDENDUM, clarifyAddendum } from '@/lib/clarify-prompt';

/**
 * 긴 문서를 쓰기 전에 되묻기(2026-12-25, 3차 묶음 C4) — 대화 화면의 시스템 프롬프트에만 붙는 규칙.
 * 큰 차이를 만드는 것이 빠졌을 때만, 한 번, 세 개까지 묻는다. 실제 모델의 행동은 단위 시험으로 볼 수 없어 따로 돌려 확인했다.
 */
describe('긴 문서를 쓰기 전에 되묻기', () => {
  it('대화 화면이 켰을 때만, 입력형 앱에는 붙지 않는다', () => {
    expect(clarifyAddendum(true, false)).toBe(CLARIFY_ADDENDUM);
    expect(clarifyAddendum(true, true)).toBeUndefined();
    expect(clarifyAddendum(false, false)).toBeUndefined();
    expect(clarifyAddendum(undefined, false)).toBeUndefined();
  });

  it('규칙 — 세 개까지·한 번만·그냥 써 달라면 쓴다·묻지 않는 경우', () => {
    for (const part of ['세 개까지', '한 번만', '그냥 써 달라고 하면', '[확인 필요]', '요약·번역·교정', '짧은 글', '묻지 말라고 한 경우']) expect(CLARIFY_ADDENDUM).toContain(part);
  });

  it('대화 라우트만 켜고, 기관 API·앱 실행은 켜지 않는다. 내 답변 지침보다 앞에 둔다', () => {
    const read = (p: string) => readFileSync(p, 'utf8');
    expect(read('src/app/api/chat/route.ts')).toContain('clarifyFirst: true');
    for (const f of ['src/lib/org-api/chat.ts', 'src/lib/apps/run-as.ts', 'src/lib/staff-ask/service.ts', 'src/lib/public-ask/service.ts']) expect(read(f)).not.toContain('clarify');
    const prepare = read('src/lib/assistant/prepare.ts');
    const line = prepare.slice(prepare.indexOf('const systemPrompt = buildSystemPrompt('));
    expect(line.indexOf('clarifyAddendum(clarifyFirst, Boolean(definition.value))')).toBeGreaterThan(-1);
    expect(line.indexOf('clarifyAddendum(')).toBeLessThan(line.indexOf('instructionsAddendum(personalInstructions)'));
  });
});
