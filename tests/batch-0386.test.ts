// tests/batch-0386.test.ts
// 기본 앱 전부를 실제 실행 순서대로(2026-12-05) — 운영에 깔린 기본 입력형 앱마다 입력 검사(renderAppInput)를 통과하는 보기 입력을 만들고,
// 중간 단계 실행기(runAppIntermediateSteps)를 가짜 모델·가짜 조회로 끝까지 돌린다. 2026-12-04에 파일 필수 기본 앱 셋이 운영에서
// 한 번도 실행되지 않은 것을 찾았다 — 정의 검사(validateAppDefinition)만으로는 실행 길의 막힘을 못 본다
import { describe, expect, it, vi } from 'vitest';
import { presetsForOrganizationType } from '@/lib/agent-presets';
import { renderAppInput, validateAppDefinition, type AppDefinition, type AppField } from '@/lib/apps/definition';
import { runAppIntermediateSteps, type AppStepRecord } from '@/lib/apps/pipeline';

const apps = presetsForOrganizationType('지방공기업').filter((p) => p.appDefinition);

function sampleValue(field: AppField): string {
  // 조문 번호 칸은 직원이 흔히 쓰는 꼴로(예전엔 '제15조 제1항'이 앞 조회를 돈 뒤 멈췄다)
  if (field.key === 'article') return '제15조 제1항';
  if (field.type === 'select') return field.options?.[0] ?? '';
  if (field.type === 'number') return '10';
  if (field.type === 'date') return '2026-12-05';
  if (field.type === 'textarea') return `${field.label} 첫째 줄\n${field.label} 둘째 줄\n${field.label} 셋째 줄`;
  return `${field.label} 시험 값`;
}

describe('기본 입력형 앱 — 실행 길', () => {
  it('모든 기관 유형의 기본 앱을 본다', () => {
    expect(apps.length).toBeGreaterThanOrEqual(19);
  });

  for (const preset of apps) {
    it(`${preset.name}: 보기 입력이 검사를 통과하고 단계가 끝까지 돈다`, async () => {
      const checked = validateAppDefinition(preset.appDefinition);
      expect(checked.ok).toBe(true);
      const def = (checked.ok ? checked.value : null) as AppDefinition;
      const raw = Object.fromEntries(def.fields.map((f) => [f.key, sampleValue(f)]));
      const input = renderAppInput(def, raw);
      expect(input.ok ? '' : input.message).toBe('');
      if (!input.ok) return;

      const steps = def.steps ?? [];
      if (steps.length === 0) return; // 단계 없는 앱은 대화 한 번
      const records: AppStepRecord[] = steps.map((s) => ({ name: s.name, status: 'pending' }));
      // 분류 단계면 첫 선택지를, 그 밖은 짧은 결과 글을 돌려준다
      const complete = vi.fn(async (request: { system: string }) => {
        const options = /선택지: (.+)$/m.exec(request.system)?.[1].split(' / ');
        return { text: options?.[0] ?? '단계 결과', usage: { model: 'm', input_tokens: 1, output_tokens: 1 } };
      });
      const lookup = vi.fn(async () => ({ content: '조회 결과', sources: [{ title: '출처', url: 'https://example.go.kr' }] }));
      const files = def.attachments ? ['원자료.hwpx'] : [];
      await runAppIntermediateSteps({
        steps, records, model: 'm', system: '역할', inputs: input.inputs, files,
        messages: [{ role: 'user', content: input.message }],
        usage: { model: 'm', input_tokens: 0, output_tokens: 0 },
        complete: complete as never, guard: async () => {}, update: () => {}, lookup: lookup as never,
      });
      // 중간 단계는 모두 끝났거나 조건으로 건너뛰었고, 마지막 단계(AI 처리)는 실행기가 이어 쓴다
      for (const r of records.slice(0, -1)) expect(['completed', 'skipped']).toContain(r.status);
      // 조회 단계를 둔 앱은 조회를 실제로 불렀다(조건으로 건너뛰지 않았으면)
      const lookupRan = steps.slice(0, -1).some((s, i) => (s.lookup || s.research) && records[i].status === 'completed');
      if (lookupRan) expect(lookup).toHaveBeenCalled();
    });
  }
});
