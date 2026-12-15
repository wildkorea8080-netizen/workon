/**
 * 0443 — 깨진 PDF·워드 하나가 서버 프로세스를 끝내던 것 (2026-12-15)
 *
 * pdf-parse에 묶인 pdf.js 워커의 GetTextContent 처리기는 쪽 글을 뽑다 실패하면 오류를 받는 쪽에 넘긴 뒤
 * `throw reason;`으로 다시 던졌고, 그 약속은 아무도 받지 않아 '처리되지 않은 거부'가 됐다 — 첨부 읽기는 오류를 잡았는데도
 * Node가 프로세스를 끝냈다(처리기가 없으면). 깨진 PDF 209개(잘린 것·바이트 바꾼 것·내용이 깨진 것) 중 10개가 그랬다.
 * mammoth(워드)도 같았다 — XML이 깨진 워드 300개 중 299개(첨부 읽기·양식 대체 목차 둘 다).
 * `scripts/patch-deps.mjs`가 설치 뒤·빌드 전에 두 라이브러리를 고친다. 같은 날 워드·엑셀·파워포인트·한글(HWPX·HWP)·CSV·TXT를
 * 깨뜨린 2,400여 개로 첨부 읽기·양식 읽기를 돌려 처리되지 않은 거부 0·3초 넘게 걸린 것 0을 확인했다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { readAttachment } from '@/lib/attachments/reader';
import { readTemplate } from '@/lib/doc-fill';

const base = join(process.cwd(), 'node_modules', 'pdf-parse', 'lib', 'pdf.js');

/** 'a'만 계속 나오는 LZW — 풀면 '명령어가 너무 긴' 쪽 내용이 된다 */
function lzwRun(byte: number): Buffer {
  const bytes: number[] = [];
  let acc = 0;
  let bits = 0;
  const put = (code: number, w: number) => {
    acc = (acc << w) | code;
    bits += w;
    while (bits >= 8) {
      bytes.push((acc >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
    acc &= (1 << bits) - 1;
  };
  put(256, 9);
  let width = 9;
  let next = 258;
  put(byte, width);
  for (let code = 258; code <= 4094; code++) {
    put(code, width);
    next++;
    if (((next + 1) & next) === 0) width = Math.min(Math.log2(next + 1) + 1, 12) | 0;
  }
  put(257, 12);
  if (bits) bytes.push((acc << (8 - bits)) & 0xff);
  return Buffer.from(bytes);
}

function brokenPdf(): Buffer {
  const stream = lzwRun(0x61);
  return Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'),
    Buffer.from('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n'),
    Buffer.from(`4 0 obj\n<< /Length ${stream.length} /Filter /LZWDecode >>\nstream\n`),
    stream,
    Buffer.from('\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'),
  ]);
}

describe('pdf.js 워커가 처리한 오류를 다시 던지지 않는다', () => {
  it('묶인 모든 판의 워커에서 다시 던지는 줄이 빠졌다(설치 뒤 patch-pdfjs)', () => {
    const versions = readdirSync(base).filter((v) => v.startsWith('v'));
    expect(versions).toContain('v1.10.100'); // pdf-parse 기본 판
    for (const v of versions) {
      const src = readFileSync(join(base, v, 'build', 'pdf.worker.js'), 'utf8');
      expect(src, v).not.toMatch(/sink\.error\(reason\);\s*throw reason;/);
    }
    expect(readFileSync(join(base, 'v1.10.100', 'build', 'pdf.worker.js'), 'utf8')).toContain('workon: 다시 던지지 않음');
  });

  it('설치 뒤와 빌드 전에 고친다', () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.postinstall).toContain('scripts/patch-deps.mjs');
    expect(pkg.scripts.prebuild).toContain('scripts/patch-deps.mjs');
    // Vercel이 올리지 않으면 설치가 'Cannot find module'로 멈춘다(2026-12-15 첫 Preview가 그랬다)
    const ignore = readFileSync(join(process.cwd(), '.vercelignore'), 'utf8').split(/\r?\n/).map((l) => l.trim());
    expect(ignore).not.toContain('scripts');
    expect(ignore).not.toContain('scripts/');
    expect(ignore).toContain('!scripts/patch-deps.mjs');
  });

  it('쪽 내용이 깨진 PDF를 읽어도 처리되지 않은 거부가 남지 않는다', async () => {
    const seen: unknown[] = [];
    const onRejection = (reason: unknown) => seen.push(reason);
    process.on('unhandledRejection', onRejection);
    try {
      await expect(readAttachment(brokenPdf(), '깨진.pdf', { parseScanned: async () => ({ readable: false, reason: 'unreadable' }) } as never)).rejects.toThrow();
      await new Promise((r) => setTimeout(r, 300));
    } finally {
      process.off('unhandledRejection', onRejection);
    }
    expect(seen).toEqual([]);
  });
});

/** 본문 XML이 깨진 워드(태그 이름에 쓸 수 없는 글자) */
async function brokenDocx(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>가</w:t></w:r></w:p><<w:p/></w:body></w:document>');
  return Buffer.from(await zip.generateAsync({ type: 'uint8array' }));
}

async function noUnhandled(run: () => Promise<unknown>): Promise<unknown[]> {
  const seen: unknown[] = [];
  const onRejection = (reason: unknown) => seen.push(reason);
  process.on('unhandledRejection', onRejection);
  try {
    await run().catch(() => undefined);
    await new Promise((r) => setTimeout(r, 300));
  } finally {
    process.off('unhandledRejection', onRejection);
  }
  return seen;
}

describe('mammoth가 XML 오류를 거부한 약속으로 돌려준다', () => {
  it('설치 뒤 고쳐져 있다', () => {
    const src = readFileSync(join(process.cwd(), 'node_modules', 'mammoth', 'lib', 'xml', 'reader.js'), 'utf8');
    expect(src).toContain('workon: 오류는 위 약속으로');
  });

  it('XML이 깨진 워드를 첨부로·양식으로 읽어도 처리되지 않은 거부가 남지 않는다', async () => {
    const bytes = await brokenDocx();
    expect(await noUnhandled(() => readAttachment(bytes, '깨진.docx'))).toEqual([]);
    await expect(readAttachment(bytes, '깨진.docx')).rejects.toThrow();
    expect(await noUnhandled(() => readTemplate(bytes, '깨진.docx'))).toEqual([]);
  });
});
