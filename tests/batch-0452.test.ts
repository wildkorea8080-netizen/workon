// 규정 비서 점검(2026-12-15) — 가짜 협회 규정 넷으로 실제 NODA·모델을 돌려 찾음
// ① 근거 칩이 '복무규정 · 복무규정 › 제3장 휴가 › 제12조'처럼 규정 이름을 두 번 보였다(NODA 절 경로의 첫 칸이 문서 제목)
// ② 직원 창이 답에서 인용하지 않은 조각까지 '근거'로 늘어놓았다('찾지 못했습니다' 답에도 근거 넷)
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { sourceLocationLabel } from '@/components/chat/source-label';

const chunk = (section: string | null, documentTitle: string, page: number | null = null) => ({ section, documentTitle, page, chunkIndex: 0 });

describe('근거 칩 — 절 경로의 첫 칸이 문서 제목이면 뗀다', () => {
  it('제목과 같은 첫 칸을 뗀다', () => {
    expect(sourceLocationLabel(chunk('가상식품산업협회 복무규정 › 제3장 휴가 › 제12조 연차휴가', '가상식품산업협회 복무규정'))).toBe('제3장 휴가 › 제12조 연차휴가');
  });
  it('띄어쓰기만 다른 것도, 제목이 첫 칸을 품은 것도(파일 이름에 연도) 뗀다', () => {
    expect(sourceLocationLabel(chunk('가상식품산업협회복무규정 › 제12조', '가상식품산업협회 복무규정'))).toBe('제12조');
    expect(sourceLocationLabel(chunk('복무규정 › 제12조', '복무규정(2025 개정)'))).toBe('제12조');
  });
  it('첫 칸만 있고 그게 제목이면 위치가 없는 것(청크 N)으로', () => {
    expect(sourceLocationLabel(chunk('가상식품산업협회 여비규정', '가상식품산업협회 여비규정'))).toBe('청크 1');
    expect(sourceLocationLabel(chunk('가상식품산업협회 여비규정', '가상식품산업협회 여비규정', 3))).toBe('p.3');
  });
  it('제목과 다른 첫 칸은 그대로(장·절·짧은 칸을 지우지 않음)', () => {
    expect(sourceLocationLabel(chunk('제3장 휴가 › 제12조', '복무규정'))).toBe('제3장 휴가 › 제12조');
    expect(sourceLocationLabel(chunk('규정 › 제1조', '가상식품산업협회 복무규정'))).toBe('규정 › 제1조');
    expect(sourceLocationLabel({ section: '복무규정 › 제1조', chunkIndex: 0 })).toBe('복무규정 › 제1조');
  });
});

describe('직원 창 — 답이 인용한 근거만 칩으로', () => {
  const ui = readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8');
  it('인용한 번호로 칩을 거르고, 인용이 없으면 찾아본 문서를 접어 둔다', () => {
    expect(ui).toMatch(/citedNumbers\(t\.answer, t\.chunks\)/);
    expect(ui).toMatch(/<details/);
    expect(ui).toMatch(/찾아본 문서/);
  });
});

describe('위치를 모르는 조각 — 직원에게 "청크 N"을 보이지 않는다', () => {
  it('칩은 제목만, 위치가 있으면 제목 · 위치', async () => {
    const { sourceChipLabel, sourcePlaceLabel } = await import('@/components/chat/source-label');
    expect(sourceChipLabel(chunk('가상식품산업협회 여비규정', '가상식품산업협회 여비규정'))).toBe('가상식품산업협회 여비규정');
    expect(sourceChipLabel(chunk('여비규정 › 별표 2', '여비규정'))).toBe('여비규정 · 별표 2');
    expect(sourcePlaceLabel({ chunkIndex: 1, similarity: 0.91 })).toBe('청크 2 • 유사도: 91.0%');
    expect(sourcePlaceLabel({ chunkIndex: 1 })).toBe('');
  });
  it('직원 창 칩·근거 창 위치 줄이 이 함수를 쓴다', () => {
    expect(readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8')).toMatch(/sourceChipLabel\(c\)/);
    expect(readFileSync('src/components/chat/SourcePanel.tsx', 'utf8')).toMatch(/sourcePlaceLabel\(source\)/);
  });
});

describe('마크다운 모양 — prose만으로는 표 선·제목이 없다(typography 플러그인 없음)', () => {
  it('src의 모든 <ReactMarkdown>이 공용 모양(ANSWER_MARKDOWN_COMPONENTS)을 쓴다', async () => {
    const { readdirSync, statSync } = await import('fs');
    const { join } = await import('path');
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) ? [p] : []; });
    const missing: string[] = [];
    for (const f of walk('src')) {
      const src = readFileSync(f, 'utf8');
      const uses = src.split('<ReactMarkdown').length - 1;
      if (!uses) continue;
      const fine = (src.match(/<ReactMarkdown[\s\S]{0,200}?ANSWER_MARKDOWN_COMPONENTS/g) ?? []).length;
      if (fine < uses) missing.push(f);
    }
    expect(missing).toEqual([]);
  });
});

describe('한국어 굵게 — 괄호로 끝나는 굵은 글 뒤에 조사가 붙으면 **가 그대로 보였다', () => {
  it('끝·시작이 문장 부호이고 바로 옆이 글자면 보이지 않는 글자(U+200B)를 끼운다', async () => {
    const { fixKoreanEmphasis } = await import('@/components/chat/answer-markdown');
    const Z = '​';
    expect(fixKoreanEmphasis('**담당 부서(인사·총무 담당)**에 확인')).toBe(`**담당 부서(인사·총무 담당)${Z}**에 확인`);
    expect(fixKoreanEmphasis('규정**(제12조)**를 보세요')).toBe(`규정**${Z}(제12조)${Z}**를 보세요`);
    expect(fixKoreanEmphasis('**"연차"**는')).toBe(`**"연차"${Z}**는`);
  });
  it('이미 되는 꼴·코드 블록은 그대로', async () => {
    const { fixKoreanEmphasis } = await import('@/components/chat/answer-markdown');
    expect(fixKoreanEmphasis('**15일**의 유급휴가')).toBe('**15일**의 유급휴가');
    expect(fixKoreanEmphasis('**결론:** 가능')).toBe('**결론:** 가능');
    expect(fixKoreanEmphasis('```\n**(a)**b\n```')).toBe('```\n**(a)**b\n```');
    expect(fixKoreanEmphasis('2 ** 3 ** 4')).toBe('2 ** 3 ** 4');
  });
  it('답을 그리는 곳이 쓴다(복사 글은 원래 답 그대로)', () => {
    for (const f of ['src/components/staff-ask/StaffAskChat.tsx', 'src/components/chat/MessageBubble.tsx', 'src/app/apps/run/page.tsx', 'src/components/apps/AppRevisePanel.tsx', 'src/components/NoticesBanner.tsx']) {
      expect(readFileSync(f, 'utf8'), f).toMatch(/fixKoreanEmphasis\(/);
    }
  });
});

describe('닫힌 근거 창 — 화면 밖에서 그림자가 오른쪽 끝(보내기 단추)을 덮었다', () => {
  it('닫혀 있으면 그림자 없이 숨긴다', () => {
    const src = readFileSync('src/components/chat/SourcePanel.tsx', 'utf8');
    expect(src).toMatch(/open \? 'translate-x-0 shadow-2xl' : 'translate-x-full invisible'/);
    expect(src).not.toMatch(/bg-white shadow-2xl border-l/);
  });
});

describe('문서 관리 — 다 읽힌 문서에도 표시', () => {
  it("ready는 '읽음 — 답의 근거로 씀'", () => {
    expect(readFileSync('src/components/admin/DocumentsManager.tsx', 'utf8')).toMatch(/case 'ready':\s*\n\s*return <span[^>]*>읽음 — 답의 근거로 씀<\/span>/);
  });
});
