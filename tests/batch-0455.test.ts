// 참고 문서 여러 개 한 번에 올리기(2026-12-15) — 관리자 '문서 관리'는 한 번에 하나만 올려 규정 수십 개를 올리려면 수십 번 해야 했다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { MAX_BATCH_UPLOAD_FILES, addPickedFiles, batchUploadMessages, uploadInTurn } from '@/lib/document-batch-upload';

const file = (name: string, size = 10) => ({ name, size }) as File;

describe('차례로 올리기', () => {
  it('차례로 올리고 진행을 알린다 — 실패·던짐은 이름·까닭을 모으고 나머지를 이어 올린다', async () => {
    const order: string[] = [];
    const progress: string[] = [];
    const r = await uploadInTurn([file('a.hwp'), file('b.pdf'), file('c.hwp')], async (f) => {
      order.push(f.name);
      if (f.name === 'b.pdf') throw new Error('net');
      if (f.name === 'c.hwp') return { ok: false, message: '상한' };
      return { ok: true, documentIds: ['d1', 'd2'] };
    }, (d, t) => progress.push(`${d}/${t}`));
    expect(order).toEqual(['a.hwp', 'b.pdf', 'c.hwp']);
    expect(progress).toEqual(['1/3', '2/3', '3/3']);
    expect(r).toEqual({ documentIds: ['d1', 'd2'], uploaded: 1, failed: [{ name: 'b.pdf', message: '네트워크 오류가 발생했습니다. 다시 시도해 주세요.' }, { name: 'c.hwp', message: '상한' }] });
  });
  it('동시에 올리지 않는다(비서당 개수 검사가 서로를 보게)', async () => {
    let running = 0; let max = 0;
    await uploadInTurn([file('a'), file('b'), file('c')], async () => {
      running++; max = Math.max(max, running);
      await new Promise((res) => setTimeout(res, 5));
      running--;
      return { ok: true, documentIds: [] };
    });
    expect(max).toBe(1);
  });
});

describe('고른 파일 더하기', () => {
  it('같은 이름·크기는 한 번만, 상한을 넘으면 넘친 수를 알린다', () => {
    const a = addPickedFiles([file('a', 1)], [file('a', 1), file('a', 2), file('b')]);
    expect(a.files.map((f) => `${f.name}:${f.size}`)).toEqual(['a:1', 'a:2', 'b:10']);
    expect(a.dropped).toBe(0);
    const many = Array.from({ length: MAX_BATCH_UPLOAD_FILES + 3 }, (_, i) => file(`f${i}`));
    const b = addPickedFiles([], many);
    expect(b.files).toHaveLength(MAX_BATCH_UPLOAD_FILES);
    expect(b.dropped).toBe(3);
  });
});

describe('안내', () => {
  it('올린 수와 못 올린 파일을 따로', () => {
    expect(batchUploadMessages({ documentIds: ['x'], uploaded: 2, failed: [] })).toEqual({ ok: '2개를 올렸습니다. 읽는 중입니다 — 다 읽으면 비서가 근거로 찾습니다.', failed: null });
    expect(batchUploadMessages({ documentIds: [], uploaded: 0, failed: [{ name: 'a.hwp', message: '형식' }] })).toEqual({ ok: null, failed: '올리지 못한 파일 1개 — a.hwp: 형식' });
  });
});

describe('화면', () => {
  const admin = readFileSync('src/components/admin/DocumentsManager.tsx', 'utf8');
  it('문서 관리 — 여러 파일 고르기·끌어 놓기, 차례로 올리기, 하나일 때만 제목·바꿀 옛 판', () => {
    expect(admin).toMatch(/type="file"\s+multiple/);
    expect(admin).toContain('pickFiles(Array.from(e.dataTransfer.files))');
    expect(admin).toContain('uploadInTurn(uploadForm.files');
    expect(admin).toContain('title: single ?');
    expect(admin).toContain('replacesId: single &&');
    expect(admin).not.toMatch(/uploadForm\.file\b/);
  });
  it('비서 편집 창 문서 탭도 같은 함수 — 던져도 나머지를 이어 올린다', () => {
    const panel = readFileSync('src/components/agents/DocumentsPanel.tsx', 'utf8');
    expect(panel).toContain('uploadInTurn(files');
    expect(panel).not.toContain('for (const file of files)');
  });
});

describe('비서 편집 창 — 상한을 넘으면 바쁨 표시 전에 멈춘다', () => {
  it('상한 검사가 setBusy(true)보다 앞', () => {
    const panel = readFileSync('src/components/agents/DocumentsPanel.tsx', 'utf8');
    const body = panel.slice(panel.indexOf('const upload = async'), panel.indexOf('const retry ='));
    expect(body.indexOf('MAX_BATCH_UPLOAD_FILES)')).toBeLessThan(body.indexOf('setBusy(true)'));
  });
});
