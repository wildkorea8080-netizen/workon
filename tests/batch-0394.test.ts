// tests/batch-0394.test.ts
// 접수 검토 메모(2026-12-06) — 접수공문 처리의 선택 산출물. 판의 요청 항목만 표준 보고서 양식에 옮긴다(모델 없음, 처리표와 같은 값).
import { describe, it, expect } from 'vitest';
import { intakeMemoValues, INTAKE_MEMO_MAX_ITEMS, type IntakeMemoContent } from '@/lib/work/workflows/items/intake-memo';
import { getWorkflowImpl, outputKeysOf, requiredOutputKeysOf } from '@/lib/work/workflows';

const item = (id: string, values: Record<string, string>, extra: Partial<IntakeMemoContent['items'][number]> = {}) => ({
  id, type: '제출', values, sourceId: 's', sourceName: '공문.txt', quote: '실적을 10. 30.까지 제출', flags: [], notes: [], ...extra,
});

describe('접수 검토 메모 칸', () => {
  it('발신·문서번호·접수일, 항목별 제출물·기한·후보·원문·확인 표시, 기한 순, 확인할 사항', () => {
    const v = intakeMemoValues({
      title: '실적 제출 요청',
      receivedOn: '2026-10-20',
      departmentName: '기획팀',
      today: '2026. 12. 6.',
      content: {
        items: [
          item('I1', { request: '3분기 실적 제출', deliverable: '실적 양식', due: '2026-10-31', period: '2026년 3분기' }),
          item('I2', { request: '사유 회신', due: '2026-10-25' }, { type: '회신', flags: ['relative_deadline'] }),
        ],
        meta: { sender: '가상광역시', docNumber: '기획-1234' },
        extra: [{ label: '담당 부서 후보', values: { I1: '기획팀' } }],
        review: [{ severity: 'warning', message: '기한이 서로 다릅니다.' }, { severity: 'info', message: '참고만' }],
      },
    });
    expect(v['제목']).toBe('실적 제출 요청 접수 검토 메모');
    expect(v['개요']).toContain('○ 발신 기관: 가상광역시');
    expect(v['개요']).toContain('○ 요청 항목 2건(제출 1·회신 1)');
    expect(v['주요 내용']).toContain('□ I1 [제출] 3분기 실적 제출');
    expect(v['주요 내용']).toContain('○ 제출물 실적 양식 · 대상 기간 2026년 3분기 · 기한 2026-10-31');
    expect(v['주요 내용']).toContain('○ 담당 부서 후보 기획팀');
    expect(v['주요 내용']).toContain('○ 원문: "실적을 10. 30.까지 제출" (공문.txt)');
    expect(v['주요 내용']).toContain('○ 확인 필요: ');
    expect(v['추진 경과'].split('\n').slice(1)).toEqual(['○ 2026-10-25 — I2 사유 회신', '○ 2026-10-31 — I1 실적 양식']);
    expect(v['향후 계획']).toContain('○ 기한이 서로 다릅니다.');
    expect(v['향후 계획']).not.toContain('참고만');
  });

  it('제목이 접수로 끝나면 겹치지 않고, 항목이 많으면 엑셀 참고, 없으면 원문 확인', () => {
    const many = Array.from({ length: INTAKE_MEMO_MAX_ITEMS + 2 }, (_, i) => item(`I${i + 1}`, { request: `요청 ${i}` }));
    const v = intakeMemoValues({ title: '요청 접수', receivedOn: '', departmentName: null, today: 'x', content: { items: many, meta: {}, extra: null, review: [] } });
    expect(v['제목']).toBe('요청 접수 검토 메모');
    expect(v['주요 내용']).toContain('○ 그 밖의 2건은 요청사항·처리표 엑셀 참고');
    expect(v['추진 경과']).toBe('');
    const empty = intakeMemoValues({ title: 'x', receivedOn: '', departmentName: null, today: 'x', content: { items: [], meta: {}, extra: null, review: [] } });
    expect(empty['주요 내용']).toContain('요청 항목을 찾지 못했습니다');
  });

  it('접수는 메모를 함께 만들지만 검토 완료는 처리표만 요구', () => {
    const impl = getWorkflowImpl('intake')!;
    expect(outputKeysOf(impl)).toEqual(['actionSheet', 'intakeMemo']);
    expect(requiredOutputKeysOf(impl)).toEqual(['actionSheet']);
  });
});
