import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import {
  SOURCE_DOCK_MIN_WIDTH, SOURCE_DOCK_PAD_CLASS, SOURCE_DOCK_WIDTH_CLASS, DOC_TEXT_CACHE_MAX,
  clearDocTextCache, isPdfName, loadDocText,
} from '@/components/chat/source-dock';

/**
 * 2026-12-24 (A3) — 근거를 원본과 나란히 보기. 넓은 화면에서는 근거 창이 화면을 덮지 않고 오른쪽 절반에 붙어,
 * 문서 글 전체를 바로 불러와 근거 자리를 칠한다. 좁은 화면은 예전 창 그대로.
 */
const ok = (text: string) => ({ ok: true as const, data: { fileName: 'a.hwpx', text, truncated: false } });

beforeEach(() => clearDocTextCache());

describe('잎 파일', () => {
  it('PDF 판정은 확장자로', () => {
    expect(isPdfName('복무규정.PDF')).toBe(true);
    expect(isPdfName('복무규정.pdf.hwpx')).toBe(false);
    expect(isPdfName(null)).toBe(false);
  });
  it('너비 기준과 클래스 — Tailwind xl(1280px)과 같아야 여백과 창이 함께 바뀐다', () => {
    expect(SOURCE_DOCK_MIN_WIDTH).toBe(1280);
    expect(SOURCE_DOCK_PAD_CLASS).toBe('xl:pr-[min(45vw,760px)]');
    expect(SOURCE_DOCK_WIDTH_CLASS).toBe('w-[min(45vw,760px)]');
    expect(readFileSync('src/components/chat/source-dock.ts', 'utf8')).not.toMatch(/^\s*import\s/m);
  });
});

describe('문서 글 기억', () => {
  it('같은 주소는 한 번만 부른다 — 같은 문서의 다른 근거를 눌러도 다시 읽지 않는다', async () => {
    let calls = 0;
    const fetcher = async () => { calls++; return ok('제1조'); };
    expect(await loadDocText('/api/documents/x/text', fetcher)).toEqual(ok('제1조'));
    expect(await loadDocText('/api/documents/x/text', fetcher)).toEqual(ok('제1조'));
    await Promise.all([loadDocText('/api/documents/y/text', fetcher), loadDocText('/api/documents/y/text', fetcher)]);
    expect(calls).toBe(2);
  });
  it('실패는 기억하지 않는다 — 다시 누르면 다시 읽는다', async () => {
    let calls = 0;
    const fetcher = async () => { calls++; return calls === 1 ? { ok: false as const, message: '원본을 지금 불러올 수 없습니다.' } : ok('제1조'); };
    expect((await loadDocText('k', fetcher)).ok).toBe(false);
    expect((await loadDocText('k', fetcher)).ok).toBe(true);
    const thrower = async () => { throw new Error('net'); };
    expect(await loadDocText('k2', thrower)).toEqual({ ok: false, message: '원문을 불러오지 못했습니다.' });
  });
  it('문서 20개까지 — 넘으면 오래된 것부터 잊는다', async () => {
    let calls = 0;
    const fetcher = async () => { calls++; return ok('x'); };
    expect(DOC_TEXT_CACHE_MAX).toBe(20);
    for (let i = 0; i <= DOC_TEXT_CACHE_MAX; i++) await loadDocText(`k${i}`, fetcher);
    await loadDocText(`k${DOC_TEXT_CACHE_MAX}`, fetcher); // 방금 것 — 기억함
    expect(calls).toBe(DOC_TEXT_CACHE_MAX + 1);
    await loadDocText('k0', fetcher); // 가장 오래된 것 — 잊음
    expect(calls).toBe(DOC_TEXT_CACHE_MAX + 2);
  });
});

describe('화면(소스)', () => {
  const panel = readFileSync('src/components/chat/SourcePanel.tsx', 'utf8');
  const dock = readFileSync('src/components/chat/SourceDock.tsx', 'utf8');
  it('넓은 화면이면 붙는 창, 아니면 예전 창', () => {
    expect(panel).toContain('useWideScreen()');
    expect(panel).toMatch(/if \(wide\) return <SourceDock /);
    expect(readFileSync('src/lib/use-wide-screen.ts', 'utf8')).toContain('SOURCE_DOCK_MIN_WIDTH');
  });
  it('붙는 창은 화면을 덮지 않는다 — 바깥 막이 없고, 글을 바로 불러온다', () => {
    expect(dock).not.toContain('fixed inset-0');
    expect(dock).not.toContain('aria-modal');
    expect(dock).toContain('SOURCE_DOCK_WIDTH_CLASS');
    expect(dock).toContain('<SourceTextBody');
    expect(dock).toMatch(/e\.key === 'Escape'/);
  });
  it('PDF 탭은 PDF일 때만, 누를 때만 원본을 부른다', () => {
    expect(dock).toContain('isPdfName(');
    expect(dock).toMatch(/tab === 'pdf'/);
    expect(dock).toContain('<iframe');
  });
  it('두 화면은 근거가 열렸을 때만 오른쪽 여백을 둔다', () => {
    expect(readFileSync('src/components/chat/ChatInterface.tsx', 'utf8')).toMatch(/openSource \? SOURCE_DOCK_PAD_CLASS : ''/);
    expect(readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8')).toMatch(/source \? SOURCE_DOCK_PAD_CLASS : ''/);
  });
  it('직원 창은 PDF 탭에 쓸 서명 주소를 열쇠로 받는다', () => {
    expect(panel).toContain('originalUrl?(');
    expect(readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8')).toMatch(/originalUrl: /);
  });
  it('글 불러오기·근거 칠하기는 두 창이 한 조각을 쓴다', () => {
    const viewer = readFileSync('src/components/chat/SourceTextViewer.tsx', 'utf8');
    expect(viewer).toContain('export function SourceTextBody');
    expect(viewer).toContain('loadDocText(');
    expect(viewer).toMatch(/<SourceTextBody /);
  });
});

// 전체 검토(2026-12-24)에서 찾은 것
describe('검토에서 찾은 것', () => {
  const dock = readFileSync('src/components/chat/SourceDock.tsx', 'utf8');
  it('붙는 창은 옛 대화 화면의 머리 막대(z-40) 위에 온다 — 제목·닫기 단추가 가려지지 않게', () => {
    expect(dock).toMatch(/fixed right-0 top-0 z-50/);
  });
  it('대화 화면의 PDF 탭은 우리 주소(프레임 금지 머리글이 붙는 307)를 프레임에 넣지 않는다 — 서명 주소를 JSON으로 받는다', () => {
    expect(dock).toContain('as=json');
    expect(dock).not.toMatch(/setPdfUrl\(href\)/);
    for (const route of ['documents', 'common-documents']) {
      const src = readFileSync(`src/app/api/${route}/[id]/original/route.ts`, 'utf8');
      expect(src).toMatch(/searchParams\.get\('as'\) === 'json'/);
      expect(src).toMatch(/data: \{ url \}/);
    }
  });
  it('PDF 탭을 떠나면 받은 주소를 버린다 — 60초 뒤 죽은 서명 주소를 다시 쓰지 않고, 실패 뒤 다시 누르면 다시 받는다', () => {
    expect(dock).toMatch(/if \(tab !== 'pdf'\) \{ setPdfUrl\(null\); setPdfError\(null\); \}/);
    expect(dock).toMatch(/\.catch\(\(\) => null\)/);
  });
  it('넓어지면 좁은 화면의 원문 보기 창을 닫아 둔다', () => {
    expect(readFileSync('src/components/chat/SourcePanel.tsx', 'utf8')).toMatch(/if \(wide\) setViewing\(false\)/);
  });
});
