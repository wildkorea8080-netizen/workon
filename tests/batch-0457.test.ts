// 한글(HWP) 규정으로 직원 바로 묻기 길을 실제 NODA·모델로 돌려 찾음(2026-12-16) — 근거 칩 위치 글 두 가지
// ① 첫 칸이 제목보다 길면('가상식품산업협회 복무규정' ⊃ 제목 '복무규정') 규정 이름이 두 번 보였다
// ② 장·절 머리가 없는 규정은 NODA가 제목 아래 본문까지 한 머리로 묶어 칩이 한 문단만큼 길었다
import { describe, expect, it } from 'vitest';
import { SECTION_PART_MAX, sourceChipLabel, sourceLocationLabel } from '@/components/chat/source-label';

const chunk = (section: string, documentTitle: string, page: number | null = 1) => ({ section, documentTitle, page, chunkIndex: 0 });

describe('근거 칩 위치 글', () => {
  it('첫 칸이 제목을 품어도 뗀다(확장자 붙은 파일 이름 제목도)', () => {
    expect(sourceLocationLabel(chunk('가상식품산업협회 복무규정 › 제3장 휴가 › 제12조 연차휴가', '복무규정'))).toBe('p.1 · 제3장 휴가 › 제12조 연차휴가');
    expect(sourceLocationLabel(chunk('가상식품산업협회 복무규정 › 제12조', '가상식품산업협회 복무규정.hwp'))).toBe('p.1 · 제12조');
  });
  it('제목 아래 본문까지 삼킨 첫 칸도 제목을 품으면 뗀다', () => {
    const head = '가상식품산업협회 여비규정 제정 2016. 1. 1. 개정 2025. 1. 1. 제1조(목적) 이 규정은 협회 임직원이 공무로 출장하는 경우 지급하는 여비에 관한 사항을 정한다.';
    expect(sourceChipLabel({ ...chunk(`${head} › 제5조 숙박비`, '여비규정') })).toBe('여비규정 · p.1 · 제5조 숙박비');
  });
  it('긴 칸은 30자에서 자른다', () => {
    const long = '가'.repeat(50);
    const out = sourceLocationLabel(chunk(`제1장 › ${long}`, '다른 문서'));
    expect(out).toBe(`p.1 · 제1장 › ${'가'.repeat(SECTION_PART_MAX)}…`);
  });
  it('짧은 제목(4자 미만)이나 장·조 칸은 떼지 않는다', () => {
    expect(sourceLocationLabel(chunk('규정집 › 제1조', '규정'))).toBe('p.1 · 규정집 › 제1조');
    expect(sourceLocationLabel(chunk('제3장 복무규정 › 제12조', '복무규정'))).toBe('p.1 · 제3장 복무규정 › 제12조');
  });
});
