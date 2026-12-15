import { describe, expect, it } from 'vitest';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import * as CFB from 'cfb';
import JSZip from 'jszip';
import {
  ZIP_MAX_ENTRIES,
  ZIP_MAX_XML_BYTES,
  ZIP_MAX_XML_BYTES_HEAVY,
  ZIP_SIZE_MISMATCH_MESSAGE,
  unpackedTooBigMessage,
  zipEntries,
  zipLimitProblem,
} from '@/lib/zip-guard';
import { PDF_MAX_TEXT_STREAM_BYTES, pdfLimitProblem } from '@/lib/attachments/pdf-guard';
import { AttachmentReadError, readAttachment } from '@/lib/attachments/reader';
import { HWP_MAX_BODY_BYTES, HwpTooBigError, extractTextFromHwp } from '@/lib/hwp';
import { readTemplate } from '@/lib/doc-fill';
import { HWPX_OPEN_MAX_XML_BYTES, openHwpx } from '@/lib/doc-fill/hwpx-core';
import { DocFillError } from '@/lib/doc-fill/errors';

// 2026-12-14 — 압축 폭탄. 170KB짜리 워드 파일(본문 XML 50MB)이 첨부 읽기에서 2GB 힙을 다 써 프로세스가 죽었고,
// 560KB짜리 PDF(쪽 내용 192MB)는 1.7GB·35초를 썼다. 풀린 크기를 라이브러리보다 먼저 본다.

const MB = 1024 * 1024;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface Entry {
  name: string;
  data: Buffer;
  /** 중앙 디렉터리에 적을 크기(속인 파일) */
  lie?: number;
}

function makeZip(entries: Entry[]): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let off = 0;
  for (const e of entries) {
    const comp = deflateRawSync(e.data);
    const name = Buffer.from(e.name);
    const size = e.lie ?? e.data.length;
    const crc = crc32(e.data) >>> 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(size, 22);
    lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(size, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(off, 42);
    local.push(lh, name, comp);
    central.push(ch, name);
    off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0);
  eo.writeUInt16LE(entries.length, 8);
  eo.writeUInt16LE(entries.length, 10);
  eo.writeUInt32LE(cd.length, 12);
  eo.writeUInt32LE(off, 16);
  return Buffer.concat([...local, cd, eo]);
}

const repeat = (unit: string, bytes: number) => Buffer.from(unit.repeat(Math.ceil(bytes / Buffer.byteLength(unit))));

const CT =
  '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const RELS =
  '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';

function docx(bodyBytes: number, lie?: number): Buffer {
  const para = '<w:p><w:r><w:t>가나다라마바사아</w:t></w:r></w:p>';
  const body = Buffer.concat([
    Buffer.from('<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'),
    repeat(para, bodyBytes),
    Buffer.from('</w:body></w:document>'),
  ]);
  return makeZip([
    { name: '[Content_Types].xml', data: Buffer.from(CT) },
    { name: '_rels/.rels', data: Buffer.from(RELS) },
    { name: 'word/document.xml', data: body, lie },
  ]);
}

function hwpx(sectionBytes: number): Buffer {
  const para = '<hp:p><hp:run><hp:t>가나다라</hp:t></hp:run></hp:p>';
  return makeZip([
    { name: 'mimetype', data: Buffer.from('application/hwp+zip') },
    { name: 'META-INF/container.xml', data: Buffer.from('<?xml version="1.0"?><container/>') },
    { name: 'Contents/content.hpf', data: Buffer.from('<?xml version="1.0"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf/"/>') },
    {
      name: 'Contents/section0.xml',
      data: Buffer.concat([
        Buffer.from('<?xml version="1.0"?><hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">'),
        repeat(para, sectionBytes),
        Buffer.from('</hs:sec>'),
      ]),
    },
  ]);
}

function hwp5(bodyBytes: number): Buffer {
  const rec = (tag: number, level: number, payload: Buffer) => {
    const h = Buffer.alloc(4);
    h.writeUInt32LE((tag & 0x3ff) | ((level & 0x3ff) << 10) | (payload.length << 20));
    return Buffer.concat([h, payload]);
  };
  const unit = Buffer.concat([rec(66, 0, Buffer.alloc(0)), rec(67, 1, Buffer.from('가나다라마바사아\r', 'utf16le'))]);
  const body = Buffer.concat(Array(Math.ceil(bodyBytes / unit.length)).fill(unit));
  const header = Buffer.alloc(256);
  header.write('HWP Document File');
  header.writeUInt32LE(0x05000300, 32);
  header.writeUInt32LE(1, 36); // 압축
  const cfb = CFB.utils.cfb_new();
  CFB.utils.cfb_add(cfb, '/FileHeader', header);
  CFB.utils.cfb_add(cfb, '/BodyText/Section0', deflateRawSync(body));
  return Buffer.from(CFB.write(cfb, { type: 'buffer' }) as Uint8Array);
}

/** 쪽 하나짜리 PDF. contentDict로 내용 스트림의 사전을 바꿔 본다 */
function pdf(contentBytes: number, contentDict = ''): Buffer {
  const content = deflateSync(repeat('BT /F1 12 Tf 72 712 Td (Hello) Tj ET\n', contentBytes));
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')];
  parts.push(Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));
  parts.push(Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'));
  parts.push(Buffer.from('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n'));
  parts.push(Buffer.from(`4 0 obj\n<< /Length ${content.length} /Filter /FlateDecode ${contentDict}>>\nstream\n`), content, Buffer.from('\nendstream\nendobj\n'));
  parts.push(Buffer.from('trailer\n<< /Root 1 0 R >>\n%%EOF'));
  return Buffer.concat(parts);
}

describe('zip 풀린 크기 검사', () => {
  it('작은 zip은 통과, zip이 아니면 판정하지 않는다', () => {
    expect(zipLimitProblem(docx(10_000))).toBeNull();
    expect(zipLimitProblem(Buffer.from('그냥 글'))).toBeNull();
    expect(zipLimitProblem(Buffer.from('PK\x03\x04깨진 파일'))).toBeNull(); // 디렉터리를 못 찾으면 라이브러리에 맡긴다
    expect(zipEntries(docx(10_000))?.map((e) => e.name)).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  });

  it('XML이 상한을 넘으면 몇 MB인지 알리고 막는다 — 워드·한글은 더 낮게', () => {
    const mid = docx(ZIP_MAX_XML_BYTES_HEAVY + MB);
    expect(zipLimitProblem(mid)).toBeNull(); // 엑셀·파워포인트 상한(16MB) 안
    expect(zipLimitProblem(mid, { maxXmlBytes: ZIP_MAX_XML_BYTES_HEAVY })).toMatch(/^파일을 풀면 너무 커서\(14MB\) 읽지 않았습니다/);
    expect(zipLimitProblem(docx(ZIP_MAX_XML_BYTES + MB))).toMatch(/^파일을 풀면 너무 커서\(\d+MB\) 읽지 않았습니다/);
  });

  it('적힌 크기를 속여도 실제로 풀어 보고 막는다', () => {
    expect(zipLimitProblem(docx(2 * MB, 1000))).toBe(ZIP_SIZE_MISMATCH_MESSAGE);
  });

  it('항목이 너무 많으면 막는다', () => {
    const many = makeZip(Array.from({ length: ZIP_MAX_ENTRIES + 1 }, (_, i) => ({ name: `a/${i}.txt`, data: Buffer.from('x') })));
    expect(zipLimitProblem(many)).toMatch(/항목이 너무 많아\(5,001개\)/);
  });

  it('첨부 읽기는 라이브러리에 넘기기 전에 막는다 — 워드·한글·엑셀', async () => {
    const t0 = Date.now();
    await expect(readAttachment(docx(30 * MB), '폭탄.docx')).rejects.toThrow(/파일을 풀면 너무 커서/);
    await expect(readAttachment(hwpx(20 * MB), '폭탄.hwpx')).rejects.toThrow(/파일을 풀면 너무 커서/);
    await expect(readAttachment(hwpx(20 * MB), '이름만.hwp')).rejects.toThrow(/파일을 풀면 너무 커서/);
    await expect(readAttachment(docx(2 * MB, 1000), '속인.docx')).rejects.toThrow(ZIP_SIZE_MISMATCH_MESSAGE);
    await expect(readAttachment(docx(30 * MB), '이름만.xlsx')).rejects.toBeInstanceOf(AttachmentReadError);
    expect(Date.now() - t0).toBeLessThan(10_000);
  });

  it('평범한 워드 첨부는 그대로 읽는다', async () => {
    const read = await readAttachment(docx(20_000), '보통.docx');
    expect(read.text).toContain('가나다라마바사아');
  });

  it('양식 읽기·HWPX 열기도 같은 검사', async () => {
    expect(await readTemplate(docx(30 * MB), '양식.docx')).toEqual({ ok: false, reason: expect.stringMatching(/파일을 풀면 너무 커서/) });
    // HWPX 열기는 본문을 글로 훑기만 해 넉넉히(32MB) — 그보다 크면 막는다
    await expect(openHwpx(hwpx(20 * MB))).resolves.toBeTruthy();
    await expect(openHwpx(hwpx(HWPX_OPEN_MAX_XML_BYTES + MB))).rejects.toBeInstanceOf(DocFillError);
    await expect(openHwpx(hwpx(HWPX_OPEN_MAX_XML_BYTES + MB))).rejects.toThrow(/파일을 풀면 너무 커서/);
  });

  it('검사는 첨부 읽기·양식 읽기·HWPX 열기의 맨 앞에 있다', () => {
    const reader = readFileSync('src/lib/attachments/reader.ts', 'utf8');
    expect(reader.indexOf('zipLimitProblem(bytes')).toBeLessThan(reader.indexOf('parsed = await parse('));
    const index = readFileSync('src/lib/doc-fill/index.ts', 'utf8');
    expect(index.indexOf('zipLimitProblem(bytes')).toBeLessThan(index.indexOf("if (format === 'hwp') return await readFallback"));
    const core = readFileSync('src/lib/doc-fill/hwpx-core.ts', 'utf8');
    expect(core.indexOf('zipLimitProblem(bytes)')).toBeLessThan(core.indexOf('JSZip.loadAsync(bytes)'));
  });

  it('JSZip이 읽는 꼴과 같은 디렉터리를 읽는다', async () => {
    const z = new JSZip();
    z.file('a.xml', '<a/>'.repeat(1000));
    z.file('b/c.rels', 'x');
    const bytes = await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    expect(zipEntries(bytes)?.map((e) => [e.name, e.size])).toEqual([
      ['a.xml', 4000],
      ['b/', 0],
      ['b/c.rels', 1],
    ]);
    expect(zipLimitProblem(bytes)).toBeNull();
  });
});

describe('HWP 5.0 본문 풀린 크기', () => {
  it('작은 HWP는 읽고, 상한을 넘게 풀리면 그 까닭으로 막는다', async () => {
    expect(await extractTextFromHwp(hwp5(10_000), '보통.hwp')).toContain('가나다라마바사아');
    await expect(extractTextFromHwp(hwp5(HWP_MAX_BODY_BYTES + MB), '폭탄.hwp')).rejects.toBeInstanceOf(HwpTooBigError);
    await expect(readAttachment(hwp5(HWP_MAX_BODY_BYTES + MB), '폭탄.hwp')).rejects.toThrow(unpackedTooBigMessage());
    expect(await readTemplate(hwp5(HWP_MAX_BODY_BYTES + MB), '양식.hwp')).toEqual({ ok: false, reason: unpackedTooBigMessage() });
  });
});

describe('PDF 압축 스트림 풀린 크기', () => {
  it('작은 PDF는 통과, 쪽 내용이 상한을 넘게 풀리면 막는다', () => {
    expect(pdfLimitProblem(pdf(100_000))).toBeNull();
    expect(pdfLimitProblem(pdf(PDF_MAX_TEXT_STREAM_BYTES + MB))).toBe(unpackedTooBigMessage());
  });

  it('그림이라 적어도 /Contents가 가리키는 스트림은 글 쪽으로 센다', () => {
    expect(pdfLimitProblem(pdf(PDF_MAX_TEXT_STREAM_BYTES + MB, '/Subtype /Image /Width 1 /Height 1 '))).toBe(unpackedTooBigMessage());
  });

  it('객체 스트림 안의 쪽 사전이 가리키는 내용도 센다', () => {
    const content = deflateSync(repeat('BT (x) Tj ET\n', PDF_MAX_TEXT_STREAM_BYTES + MB));
    const objStm = deflateSync(Buffer.from('3 0 << /Type /Page /Contents 4 0 R >>'));
    const bytes = Buffer.concat([
      Buffer.from('%PDF-1.5\n'),
      Buffer.from(`5 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Length ${objStm.length} /Filter /FlateDecode >>\nstream\n`),
      objStm,
      Buffer.from('\nendstream\nendobj\n'),
      Buffer.from(`4 0 obj\n<< /Length ${content.length} /Filter /FlateDecode /Subtype /Image >>\nstream\n`),
      content,
      Buffer.from('\nendstream\nendobj\n%%EOF'),
    ]);
    expect(pdfLimitProblem(bytes)).toBe(unpackedTooBigMessage());
  });

  it('첨부 읽기가 pdf.js 전에 막는다', async () => {
    const t0 = Date.now();
    await expect(readAttachment(pdf(PDF_MAX_TEXT_STREAM_BYTES + MB), '폭탄.pdf')).rejects.toThrow(unpackedTooBigMessage());
    expect(Date.now() - t0).toBeLessThan(5_000);
  });
});
