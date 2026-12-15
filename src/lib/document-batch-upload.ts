// src/lib/document-batch-upload.ts
// 참고 문서 여러 개를 차례로 올리기(2026-12-15) — 관리자 '문서 관리'는 한 번에 하나만 올려, 규정 수십 개를 올리려면
// 같은 일을 수십 번 해야 했다. 하나가 실패해도(던져도) 나머지를 이어 올리고, 무엇을 못 올렸는지 이름과 까닭을 모은다.
// 화면 공용 잎 파일 — 올리기 함수는 받아서 쓴다(시험이 바꿔 끼움)

/** 한 번에 고를 수 있는 파일 수 — 비서 상한(지금 판 300개)과 따로, 한 번 올리기가 너무 길어지지 않게 */
export const MAX_BATCH_UPLOAD_FILES = 50;

export type BatchUploadOne = (file: File) => Promise<{ ok: true; documentIds: string[] } | { ok: false; message: string }>;
export type BatchUploadResult = { documentIds: string[]; uploaded: number; failed: { name: string; message: string }[] };

/** 차례로 올린다(동시에 올리면 비서당 개수 검사가 서로를 못 본다). onProgress(지금 몇 번째, 전체) */
export async function uploadInTurn(files: File[], uploadOne: BatchUploadOne, onProgress?: (done: number, total: number) => void): Promise<BatchUploadResult> {
  const out: BatchUploadResult = { documentIds: [], uploaded: 0, failed: [] };
  for (let i = 0; i < files.length; i++) {
    onProgress?.(i + 1, files.length);
    try {
      const r = await uploadOne(files[i]);
      if (r.ok) { out.documentIds.push(...r.documentIds); out.uploaded++; }
      else out.failed.push({ name: files[i].name, message: r.message });
    } catch {
      out.failed.push({ name: files[i].name, message: '네트워크 오류가 발생했습니다. 다시 시도해 주세요.' });
    }
  }
  return out;
}

/** 고른 파일을 더하기 — 같은 이름·크기는 한 번만, 상한까지. 넘친 수를 함께 돌려준다 */
export function addPickedFiles(current: File[], picked: File[]): { files: File[]; dropped: number } {
  const seen = new Set(current.map((f) => `${f.name}\u0000${f.size}`));
  const files = [...current];
  let dropped = 0;
  for (const f of picked) {
    const key = `${f.name}\u0000${f.size}`;
    if (seen.has(key)) continue;
    if (files.length >= MAX_BATCH_UPLOAD_FILES) { dropped++; continue; }
    seen.add(key);
    files.push(f);
  }
  return { files, dropped };
}

/** 결과 안내 — 성공 문장과 실패 문장(없으면 null) */
export function batchUploadMessages(r: BatchUploadResult): { ok: string | null; failed: string | null } {
  return {
    ok: r.uploaded ? `${r.uploaded}개를 올렸습니다. 읽는 중입니다 — 다 읽으면 비서가 근거로 찾습니다.` : null,
    failed: r.failed.length ? `올리지 못한 파일 ${r.failed.length}개 — ${r.failed.map((f) => `${f.name}: ${f.message}`).join(' / ')}` : null,
  };
}
