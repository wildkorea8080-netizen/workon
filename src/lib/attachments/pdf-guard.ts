import { inflateSync } from 'node:zlib';
import { unpackedTooBigMessage } from '@/lib/zip-guard';

/**
 * PDF를 pdf-parse(pdf.js)에 넘기기 **전에** 압축 스트림이 얼마나 풀리는지 본다 — zip-guard의 PDF 짝.
 *
 * 2026-12-14에 잰 것: 560KB짜리 PDF(쪽 내용 스트림이 풀면 192MB)를 첨부 읽기에 넣으면 1.7GB·35초를 썼다
 * (조금만 더 크면 프로세스가 죽는다). pdf.js는 글을 뽑을 때 쪽 내용·폼·객체 스트림을 다 풀어 읽고, 그림은 풀지 않는다.
 *
 * - 필터 사슬을 차례로 풀어 본다 — FlateDecode·LZWDecode·RunLengthDecode·ASCII85Decode·ASCIIHexDecode(줄임 이름 포함).
 *   2026-12-15에 잰 것: FlateDecode를 ASCII85로 한 번 감싼 716KB PDF가 2.2GB·94초, LZW 138KB가 488MB(크기에 비례해 커짐) —
 *   첫 필터가 FlateDecode인 것만 보던 때 빠져나갔다. 그 밖의 필터(그림 코덱·암호)를 만나면 거기서 멈추고 판정하지 않는다.
 * - 글 쪽 스트림(그림·글꼴이 아닌 것, 그리고 /Contents가 가리키는 것 — 사전에 Image라 적어도)은 PDF_MAX_TEXT_STREAM_BYTES,
 *   글꼴까지 더한 합은 PDF_MAX_STREAM_BYTES까지. 상한을 걸고 풀어 보고, 넘으면 막는다. 깨진 압축은 판정하지 않는다.
 * - 그림은 풀지 않는다(pdf.js도 글을 뽑을 때 풀지 않는다 — 스캔 PDF는 그림이 대부분이다).
 */

const MB = 1024 * 1024;
export const PDF_MAX_TEXT_STREAM_BYTES = 48 * MB;
export const PDF_MAX_STREAM_BYTES = 256 * MB;

interface PdfStream {
  obj: number | null;
  dict: string;
  start: number;
  end: number;
}

function findStreams(s: string, bytes: Buffer): PdfStream[] {
  const out: PdfStream[] = [];
  const re = /stream(?:\r\n|\n|\r)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (s.slice(Math.max(0, m.index - 3), m.index) === 'end') continue;
    const windowStart = Math.max(0, m.index - 8192);
    const window = s.slice(windowStart, m.index);
    const objRe = /(\d+)\s+\d+\s+obj\b/g;
    let last: RegExpExecArray | null = null;
    let o: RegExpExecArray | null;
    while ((o = objRe.exec(window))) last = o;
    const dict = last ? window.slice(last.index + last[0].length) : window;
    const start = m.index + m[0].length;
    const direct = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
    let end = direct ? start + Number(direct[1]) : -1;
    if (end < start || end > bytes.length) {
      end = s.indexOf('endstream', start);
      if (end < 0) continue;
    }
    out.push({ obj: last ? Number(last[1]) : null, dict, start, end });
    re.lastIndex = end;
  }
  return out;
}

/** 사전의 필터 이름들(차례대로). 필터가 없으면 빈 배열 */
function filtersOf(dict: string): string[] {
  const arr = /\/Filter\s*\[([^\]]*)\]/.exec(dict);
  if (arr) return [...arr[1].matchAll(/\/(\w+)/g)].map((m) => m[1]);
  const one = /\/Filter\s*\/(\w+)/.exec(dict);
  return one ? [one[1]] : [];
}
const isImage = (dict: string) => /\/Subtype\s*\/Image\b/.test(dict);
const isFont = (dict: string) => /\/Length[123]\b|\/Subtype\s*\/(?:Type1C|CIDFontType0C|OpenType)\b/.test(dict);

/** /Contents가 가리키는 객체 번호 */
function contentRefs(text: string, into: Set<number>): void {
  for (const m of text.matchAll(/\/Contents\s+(\d+)\s+\d+\s+R/g)) into.add(Number(m[1]));
  for (const m of text.matchAll(/\/Contents\s*\[([^\]]*)\]/g)) {
    for (const r of m[1].matchAll(/(\d+)\s+\d+\s+R/g)) into.add(Number(r[1]));
  }
}

export class PdfStreamTooBig extends Error {}
const TooBig = PdfStreamTooBig;

/** 상한(limit 바이트)을 넘게 풀리면 TooBig, 풀 수 없으면(모르는 필터·깨진 자료) null */
function decodeChain(raw: Buffer, dict: string, limit: number): Buffer | null {
  let data = raw;
  for (const name of filtersOf(dict)) {
    const out = decodeOne(name, data, dict, limit);
    if (!out) return null;
    data = out;
  }
  return data;
}

function decodeOne(name: string, data: Buffer, dict: string, limit: number): Buffer | null {
  const cap = Math.max(limit, 1);
  switch (name) {
    case 'FlateDecode':
    case 'Fl':
      try {
        return inflateSync(data, { maxOutputLength: cap });
      } catch (err) {
        if ((err as { code?: string })?.code === 'ERR_BUFFER_TOO_LARGE') throw new TooBig();
        return null;
      }
    case 'LZWDecode':
    case 'LZW': {
      const early = /\/EarlyChange\s+0\b/.test(dict) ? 0 : 1;
      return lzwDecode(data, early, cap);
    }
    case 'RunLengthDecode':
    case 'RL':
      return runLengthDecode(data, cap);
    case 'ASCII85Decode':
    case 'A85':
      return ascii85Decode(data, cap);
    case 'ASCIIHexDecode':
    case 'AHx':
      return asciiHexDecode(data);
    default:
      return null;
  }
}

/** 자라는 출력 버퍼 — 상한을 넘으면 TooBig */
class Sink {
  private buf = Buffer.alloc(64 * 1024);
  length = 0;
  constructor(private readonly cap: number) {}
  push(byte: number): void {
    if (this.length >= this.cap) throw new TooBig();
    if (this.length === this.buf.length) {
      const next = Buffer.alloc(Math.min(this.buf.length * 2, Math.max(this.cap, this.buf.length + 1)));
      this.buf.copy(next);
      this.buf = next;
    }
    this.buf[this.length++] = byte;
  }
  result(): Buffer {
    return this.buf.subarray(0, this.length);
  }
}

/** pdf.js LZWStream과 같은 규칙(9~12비트, 256 = 처음부터, 257 = 끝) */
function lzwDecode(data: Buffer, earlyChange: number, cap: number): Buffer {
  const out = new Sink(cap);
  const prefix = new Uint16Array(4096);
  const last = new Uint8Array(4096);
  const lengths = new Uint16Array(4096);
  for (let i = 0; i < 256; i++) {
    last[i] = i;
    lengths[i] = 1;
  }
  const seq = new Uint8Array(4096);
  let seqLen = 0;
  let codeLength = 9;
  let nextCode = 258;
  let prevCode = 0;
  let cached = 0;
  let bits = 0;
  let pos = 0;
  for (;;) {
    while (bits < codeLength) {
      if (pos >= data.length) return out.result();
      cached = ((cached << 8) | data[pos++]) >>> 0;
      bits += 8;
    }
    bits -= codeLength;
    const code = (cached >>> bits) & ((1 << codeLength) - 1);
    cached &= (1 << bits) - 1;
    const hasPrev = seqLen > 0;
    if (code < 256) {
      seq[0] = code;
      seqLen = 1;
    } else if (code >= 258) {
      if (code < nextCode) {
        seqLen = lengths[code];
        for (let j = seqLen - 1, q = code; j >= 0; j--) {
          seq[j] = last[q];
          q = prefix[q];
        }
      } else if (seqLen > 0 && seqLen < seq.length) {
        seq[seqLen++] = seq[0];
      } else {
        return out.result(); // 깨진 자료 — pdf.js도 엉뚱하게 읽는다
      }
    } else if (code === 256) {
      codeLength = 9;
      nextCode = 258;
      seqLen = 0;
      continue;
    } else {
      return out.result();
    }
    if (hasPrev && nextCode < 4096) {
      prefix[nextCode] = prevCode;
      lengths[nextCode] = lengths[prevCode] + 1;
      last[nextCode] = seq[0];
      nextCode++;
      const n = nextCode + earlyChange;
      if ((n & (n - 1)) === 0) codeLength = Math.min(Math.log2(n) + 1, 12) | 0;
    }
    prevCode = code;
    for (let j = 0; j < seqLen; j++) out.push(seq[j]);
  }
}

function runLengthDecode(data: Buffer, cap: number): Buffer {
  const out = new Sink(cap);
  let i = 0;
  while (i < data.length) {
    const n = data[i++];
    if (n === 128) break;
    if (n < 128) {
      for (let k = 0; k <= n && i < data.length; k++) out.push(data[i++]);
    } else {
      if (i >= data.length) break;
      const b = data[i++];
      for (let k = 0; k < 257 - n; k++) out.push(b);
    }
  }
  return out.result();
}

function ascii85Decode(data: Buffer, cap: number): Buffer {
  const out = new Sink(cap);
  const group: number[] = [];
  const flush = (count: number) => {
    let v = 0;
    for (let k = 0; k < 5; k++) v = v * 85 + (k < group.length ? group[k] : 84);
    for (let k = 0; k < count; k++) out.push((v >>> (24 - 8 * k)) & 0xff);
  };
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (c === 0x7e) break; // ~>
    if (c <= 0x20) continue;
    if (c === 0x7a && group.length === 0) {
      for (let k = 0; k < 4; k++) out.push(0);
      continue;
    }
    if (c < 0x21 || c > 0x75) continue;
    group.push(c - 33);
    if (group.length === 5) {
      flush(4);
      group.length = 0;
    }
  }
  if (group.length > 1) flush(group.length - 1);
  return out.result();
}

function asciiHexDecode(data: Buffer): Buffer {
  const s = data.toString('latin1');
  const end = s.indexOf('>');
  const hex = (end >= 0 ? s.slice(0, end) : s).replace(/[^0-9a-fA-F]/g, '');
  return Buffer.from(hex.length % 2 ? hex + '0' : hex, 'hex');
}

/** 스트림 하나를 사전의 필터 사슬대로 푼다(시험용) — 상한을 넘으면 PdfStreamTooBig, 못 풀면 null */
export const decodePdfStream = decodeChain;

/** 걸리면 사람이 읽을 까닭(한국어), 괜찮으면 null */
export function pdfLimitProblem(bytes: Buffer): string | null {
  const s = bytes.toString('latin1');
  const streams = findStreams(s, bytes).filter((st) => filtersOf(st.dict).length > 0);
  let total = 0;
  let text = 0;
  const decode = (st: PdfStream, textBudget: boolean): Buffer | null => {
    const limit = Math.min(PDF_MAX_STREAM_BYTES - total, textBudget ? PDF_MAX_TEXT_STREAM_BYTES - text : Infinity);
    const out = decodeChain(bytes.subarray(st.start, st.end), st.dict, limit);
    if (out) {
      total += out.length;
      if (textBudget) text += out.length;
    }
    return out;
  };
  try {
    // 객체 스트림 안에 쪽 사전(/Contents)이 들어 있을 수 있다 — 먼저 풀어 함께 본다
    const refs = new Set<number>();
    contentRefs(s, refs);
    const objStreams = streams.filter((st) => /\/Type\s*\/ObjStm\b/.test(st.dict));
    for (const st of objStreams) {
      const out = decode(st, true);
      if (out) contentRefs(out.toString('latin1'), refs);
    }
    for (const st of streams) {
      if (objStreams.includes(st)) continue;
      const content = st.obj !== null && refs.has(st.obj);
      // 그림은 pdf.js가 글을 뽑을 때 풀지 않는다 — 풀어 세면 큰 스캔 PDF(Flate 그림 수백 쪽)를 까닭 없이 막는다
      if (!content && isImage(st.dict)) continue;
      decode(st, content || !isFont(st.dict));
    }
  } catch (err) {
    if (err instanceof PdfStreamTooBig) return unpackedTooBigMessage();
    throw err;
  }
  return null;
}
