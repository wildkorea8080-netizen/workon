import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { homeGreeting, HOME_FAVORITE_COUNT } from '@/components/work/home-greeting';
import { chatToolChips } from '@/lib/chat-tools';
import { attachmentReadyText } from '@/lib/attachments/chip-text';
import { batchProgress } from '@/lib/apps/batch-progress';

/**
 * 2026-12-25 — 2차 묶음(원래 버전 화면 다듬기, 사용자 결정: B1·B2·B4·B5 — B3 보고서 보기는 미룸).
 * 새 기능이 아니라 있는 것을 보기 좋게: 업무 홈 인사·업무 여섯, 대화 입력창 도구 묶기, 첨부 칩의 쪽 수, 일괄 실행 진행 막대.
 * 설계 `docs/superpowers/specs/2026-12-25-original-ui-polish-design.md`
 */
describe('B1 업무 홈 인사', () => {
  it('이름과 직위가 있으면 함께 부른다', () => {
    expect(homeGreeting('홍길동', '주무관')).toBe('홍길동 주무관님, 오늘 어떤 업무를 처리하시겠어요?');
  });
  it('직위가 없으면 이름만, 이름도 없으면 지금 제목 그대로', () => {
    expect(homeGreeting('홍길동', null)).toBe('홍길동님, 오늘 어떤 업무를 처리하시겠어요?');
    expect(homeGreeting(' 홍길동 ', '  ')).toBe('홍길동님, 오늘 어떤 업무를 처리하시겠어요?');
    expect(homeGreeting(null, '주무관')).toBe('오늘 어떤 업무를 처리하시겠어요?');
    expect(homeGreeting('', undefined)).toBe('오늘 어떤 업무를 처리하시겠어요?');
  });
  it('긴 이름·직위는 제목을 밀어내지 않게 자른다, 직위 끝의 "님"은 겹치지 않는다', () => {
    expect(homeGreeting('가'.repeat(40), null)).toBe(`${'가'.repeat(20)}…님, 오늘 어떤 업무를 처리하시겠어요?`);
    expect(homeGreeting('홍길동', '팀장님')).toBe('홍길동 팀장님, 오늘 어떤 업무를 처리하시겠어요?');
  });
  it('업무 홈은 그 인사를 쓰고 업무 비서 여섯을 보인다, 내 정보를 못 읽어도 화면은 그대로', () => {
    expect(HOME_FAVORITE_COUNT).toBe(6);
    const src = readFileSync('src/components/work/WorkHome.tsx', 'utf8');
    expect(src).toContain('homeGreeting(');
    expect(src).toContain('.slice(0, HOME_FAVORITE_COUNT)');
    expect(src).toContain("fetchOkJson<{ data?: { name?: string | null; jobTitle?: string | null } }>('/api/my/profile')");
  });
});

describe('B2 대화 입력창 도구', () => {
  it('고른 것만 표시로 — 태그·적용 기준일', () => {
    expect(chatToolChips([], '')).toEqual([]);
    expect(chatToolChips(['예산', '인사'], '')).toEqual([{ kind: 'tags', text: '문서 좁히기: 예산 · 인사' }]);
    expect(chatToolChips([], '2025-01-01')).toEqual([{ kind: 'basis', text: '적용 기준일 2025-01-01' }]);
    expect(chatToolChips(['예산'], '2025-01-01').map((c) => c.kind)).toEqual(['tags', 'basis']);
  });
  it('대화 화면 — 도구 단추 하나로 펼치고, 접혀 있어도 고른 것은 보이고 지울 수 있다', () => {
    const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
    expect(src).toMatch(/aria-expanded=\{toolsOpen\}/);
    expect(src).toContain('chatToolChips(');
    // 문서 좁히기·기준일·지난 파일·문구·지침은 펼친 칸 안에만
    const panel = src.slice(src.indexOf('id="chat-tools"'), src.indexOf('{/* 도구 칸 끝 */}'));
    for (const piece of ['<DocTagFilter', 'aria-label="적용 기준일"', '<ReusableFilePicker', '<SavedPromptPicker', '<ChatInstructionsButton']) {
      expect(panel).toContain(piece);
      expect(src.split(piece).length - 1).toBe(1);
    }
    // 접힌 채의 표시에서 지우기
    expect(src).toMatch(/c\.kind === 'tags' \? setDocTags\(\[\]\) : setBasisDate\(''\)/);
    // 다른 비서로 바꾸면 접는다(앞 비서의 도구 칸이 남지 않게)
    expect(src).toMatch(/setToolsOpen\(false\)/);
  });
});

describe('B4 첨부 칩', () => {
  const s = (over: Record<string, unknown>) => ({ kind: 'document', chars: 10, tables: [], ...over }) as never;
  it('쪽 수와 표 수를 함께', () => {
    expect(attachmentReadyText(s({ pages: 12, tables: [{}, {}] }))).toBe('준비됨 · 12쪽 · 표 2개');
    expect(attachmentReadyText(s({ pages: 3 }))).toBe('준비됨 · 3쪽');
    expect(attachmentReadyText(s({ tables: [{}] }))).toBe('준비됨 · 표 1개');
  });
  it('발표자료는 장, 엑셀은 시트 수', () => {
    expect(attachmentReadyText(s({ kind: 'presentation', pages: 20 }))).toBe('준비됨 · 20장');
    expect(attachmentReadyText(s({ kind: 'spreadsheet', sheets: ['a', 'b'], tables: [{}, {}, {}] }))).toBe('준비됨 · 시트 2개 · 표 3개');
  });
  it('요약이 없거나 값이 이상하면 지어내지 않는다', () => {
    expect(attachmentReadyText(null)).toBe('준비됨');
    expect(attachmentReadyText(undefined)).toBe('준비됨');
    expect(attachmentReadyText(s({ pages: 0 }))).toBe('준비됨');
    expect(attachmentReadyText(s({ pages: 1.5 }))).toBe('준비됨');
    expect(attachmentReadyText({ kind: 'document' } as never)).toBe('준비됨');
  });
  it('칩이 그 글을 쓴다', () => {
    expect(readFileSync('src/components/chat/AttachmentChips.tsx', 'utf8')).toContain('attachmentReadyText(chip.attachment?.summary)');
  });
});

describe('B5 일괄 실행 진행 막대', () => {
  it('완료·실패·건너뜀의 비율 — 합이 100을 넘지 않는다', () => {
    expect(batchProgress({ total: 10, done: 3, failed: 1, skipped: 0 })).toEqual({ done: 30, failed: 10, skipped: 0, finished: 4, label: '10줄 중 4줄 끝남' });
    expect(batchProgress({ total: 3, done: 1, failed: 1, skipped: 1 })).toMatchObject({ finished: 3 });
    const p = batchProgress({ total: 3, done: 1, failed: 1, skipped: 1 });
    expect(p.done + p.failed + p.skipped).toBeLessThanOrEqual(100);
  });
  it('이상한 수(0줄·음수·합이 넘침)에도 막대가 깨지지 않는다', () => {
    expect(batchProgress({ total: 0, done: 0, failed: 0, skipped: 0 })).toEqual({ done: 0, failed: 0, skipped: 0, finished: 0, label: '0줄 중 0줄 끝남' });
    const over = batchProgress({ total: 2, done: 5, failed: -1, skipped: 9 });
    expect(over.done).toBe(100);
    expect(over.failed).toBe(0);
    expect(over.skipped).toBe(0);
    expect(over.finished).toBe(2);
  });
  it('목록이 막대를 그린다(읽는 장치에는 글로)', () => {
    const src = readFileSync('src/components/apps/AppBatchPanel.tsx', 'utf8');
    expect(src).toContain('batchProgress(b)');
    expect(src).toMatch(/role="progressbar"/);
    expect(src).toMatch(/aria-valuetext=\{progress\.label\}/);
  });
});
