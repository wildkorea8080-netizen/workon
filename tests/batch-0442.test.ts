/**
 * 0442 — PDF 압축 폭탄을 다른 필터로 감싸 빠져나가던 것 (2026-12-15)
 *
 * 0438의 검사는 첫 필터가 FlateDecode인 스트림만 풀어 보았다. 같은 폭탄을 ASCII85로 한 번 감싸면
 * ([/ASCII85Decode /FlateDecode]) 716KB 파일이 2.2GB·94초, LZW 138KB가 488MB(크기에 비례)를 썼다.
 * 이제 필터 사슬을 차례로 상한을 걸고 풀고, 그림은 풀지 않는다(pdf.js도 글을 뽑을 때 풀지 않는다).
 */
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  decodePdfStream,
  PDF_MAX_STREAM_BYTES,
  PDF_MAX_TEXT_STREAM_BYTES,
  PdfStreamTooBig,
  pdfLimitProblem,
} from '@/lib/attachments/pdf-guard';
import { readAttachment } from '@/lib/attachments/reader';
import { unpackedTooBigMessage } from '@/lib/zip-guard';

const MB = 1024 * 1024;

function repeat(line: string, bytes: number): Buffer {
  const one = Buffer.from(line);
  return Buffer.alloc(Math.ceil(bytes / one.length) * one.length, one);
}

function a85(buf: Buffer): Buffer {
  let out = '';
  for (let i = 0; i < buf.length; i += 4) {
    const chunk = Buffer.alloc(4);
    const n = buf.copy(chunk, 0, i, i + 4);
    let v = chunk.readUInt32BE(0);
    if (v === 0 && n === 4) {
      out += 'z';
      continue;
    }
    const c: string[] = [];
    for (let k = 0; k < 5; k++) {
      c.unshift(String.fromCharCode((v % 85) + 33));
      v = Math.floor(v / 85);
    }
    out += c.slice(0, n + 1).join('');
  }
  return Buffer.from(`${out}~>`, 'latin1');
}

/** 한 글자만 계속 — 코드 byte, 258, 259, … 4094를 cycles번(9~12비트를 모두 지남) */
function lzwRun(byte: number, cycles: number): Buffer {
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
  for (let c = 0; c < cycles; c++) {
    put(256, c === 0 ? 9 : 12);
    let width = 9;
    let next = 258;
    put(byte, width);
    for (let code = 258; code <= 4094; code++) {
      put(code, width);
      next++;
      if (((next + 1) & next) === 0) width = Math.min(Math.log2(next + 1) + 1, 12) | 0;
    }
  }
  put(257, 12);
  if (bits) bytes.push((acc << (8 - bits)) & 0xff);
  return Buffer.from(bytes);
}
/** 위 한 바퀴가 풀리는 길이 — 1 + 2 + … + 3838 */
const LZW_CYCLE_BYTES = (3838 * 3839) / 2;

function pdfWith(stream: Buffer, dict: string): Buffer {
  return Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'),
    Buffer.from('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n'),
    Buffer.from(`4 0 obj\n<< /Length ${stream.length} ${dict} >>\nstream\n`),
    stream,
    Buffer.from('\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'),
  ]);
}

const TEXT = 'BT /F1 12 Tf 72 712 Td (Hello) Tj ET\n';

describe('필터 사슬 풀기', () => {
  it('ASCII85·ASCIIHex·RunLength·LZW를 원래 바이트로 푼다', () => {
    const raw = Buffer.from('BT (가나다 123) Tj ET\n\0\0\0\0끝');
    expect(decodePdfStream(a85(raw), '/Filter /ASCII85Decode', MB)).toEqual(raw);
    expect(decodePdfStream(Buffer.from(`${raw.toString('hex')} >`), '/Filter /AHx', MB)).toEqual(raw);
    // RunLength: 리터럴 3바이트 + 'x' 100번 + 끝
    const rl = Buffer.from([2, 0x61, 0x62, 0x63, 257 - 100, 0x78, 128]);
    expect(decodePdfStream(rl, '/Filter /RunLengthDecode', MB)?.toString()).toBe(`abc${'x'.repeat(100)}`);
    const lzw = decodePdfStream(lzwRun(0x20, 2), '/Filter /LZWDecode', 64 * MB);
    expect(lzw?.length).toBe(LZW_CYCLE_BYTES * 2);
    expect(lzw?.every((b) => b === 0x20)).toBe(true);
  });

  it('사슬을 차례로 — [/ASCII85Decode /FlateDecode]', () => {
    const raw = repeat(TEXT, 10_000);
    expect(decodePdfStream(a85(deflateSync(raw)), '/Filter [/ASCII85Decode /FlateDecode]', MB)).toEqual(raw);
  });

  it('상한을 넘으면 어느 필터든 멈춘다', () => {
    expect(() => decodePdfStream(lzwRun(0x20, 1), '/Filter /LZW', MB)).toThrow(PdfStreamTooBig);
    expect(() => decodePdfStream(Buffer.from([257 - 128, 0x20, 257 - 128, 0x20]), '/Filter /RL', 200)).toThrow(PdfStreamTooBig);
    expect(() => decodePdfStream(a85(Buffer.alloc(4000)), '/Filter /A85', 1000)).toThrow(PdfStreamTooBig); // 'z' 하나가 4바이트
  });

  it('모르는 필터(그림 코덱)를 만나면 판정하지 않는다', () => {
    expect(decodePdfStream(Buffer.from('xx'), '/Filter /DCTDecode', MB)).toBeNull();
    expect(decodePdfStream(deflateSync(Buffer.from('x')), '/Filter [/FlateDecode /JBIG2Decode]', MB)).toBeNull();
  });
});

describe('감싼 폭탄을 막는다', () => {
  const bomb = repeat(TEXT, PDF_MAX_TEXT_STREAM_BYTES + MB);

  it('ASCII85·ASCIIHex로 감싼 Flate 폭탄', () => {
    expect(pdfLimitProblem(pdfWith(a85(deflateSync(bomb)), '/Filter [/ASCII85Decode /FlateDecode]'))).toBe(unpackedTooBigMessage());
    expect(pdfLimitProblem(pdfWith(Buffer.from(`${deflateSync(bomb).toString('hex')}>`), '/Filter [/AHx /Fl]'))).toBe(unpackedTooBigMessage());
  });

  it('LZW 폭탄 — 작은 것은 통과', () => {
    const cycles = Math.ceil((PDF_MAX_TEXT_STREAM_BYTES + MB) / LZW_CYCLE_BYTES);
    expect(pdfLimitProblem(pdfWith(lzwRun(0x20, cycles), '/Filter /LZWDecode'))).toBe(unpackedTooBigMessage());
    expect(pdfLimitProblem(pdfWith(lzwRun(0x20, 1), '/Filter /LZWDecode'))).toBeNull();
  });

  it('첨부 읽기가 pdf.js 전에 막고, 감싼 작은 PDF는 지나간다', async () => {
    const t0 = Date.now();
    await expect(readAttachment(pdfWith(a85(deflateSync(bomb)), '/Filter [/ASCII85Decode /FlateDecode]'), '감싼 폭탄.pdf')).rejects.toThrow(
      unpackedTooBigMessage(),
    );
    expect(Date.now() - t0).toBeLessThan(5_000);
    // 감싼 작은 PDF는 검사를 지난다(읽기는 pdf.js 몫 — 손으로 짠 xref 없는 파일은 pdf.js가 들쭉날쭉 읽어 여기서는 보지 않는다)
    expect(pdfLimitProblem(pdfWith(a85(deflateSync(repeat(TEXT, 2_000))), '/Filter [/ASCII85Decode /FlateDecode]'))).toBeNull();
  });
});

describe('그림은 풀지 않는다', () => {
  it('/Contents가 가리키지 않는 큰 그림 스트림은 상한에 세지 않는다 — 큰 스캔 PDF', () => {
    const image = deflateSync(Buffer.alloc(PDF_MAX_STREAM_BYTES + MB));
    const bytes = Buffer.concat([
      pdfWith(deflateSync(Buffer.from('q 612 0 0 792 0 0 cm /Im1 Do Q')), '/Filter /FlateDecode').subarray(0, -'trailer\n<< /Root 1 0 R >>\n%%EOF'.length),
      Buffer.from(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /Length ${image.length} /Filter /FlateDecode >>\nstream\n`),
      image,
      Buffer.from('\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'),
    ]);
    expect(pdfLimitProblem(bytes)).toBeNull();
  });

  it('그림이라 적어도 /Contents가 가리키면 센다(0438 그대로)', () => {
    expect(pdfLimitProblem(pdfWith(a85(deflateSync(repeat(TEXT, PDF_MAX_TEXT_STREAM_BYTES + MB))), '/Filter [/A85 /Fl] /Subtype /Image'))).toBe(
      unpackedTooBigMessage(),
    );
  });
});
