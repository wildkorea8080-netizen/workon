import { inflateRawSync } from 'node:zlib';

/**
 * 올린 zip 꼴 파일(엑셀·워드·파워포인트·한글 HWPX)을 라이브러리에 넘기기 **전에** 풀린 크기를 본다 — 잎 파일.
 *
 * 압축은 수백 배로 부풀 수 있다. 2026-12-14에 잰 것: 170KB짜리 워드 파일(본문 XML 50MB)을 첨부 읽기에 넣으면
 * mammoth가 2GB 힙을 다 써 프로세스가 죽었다(엑셀·한글·파워포인트도 XML 1MB에 40~80MB를 쓴다). 서버 함수는
 * 한 인스턴스가 여러 요청을 함께 받으므로, 첨부 하나가 다른 직원의 대화까지 끊는다.
 *
 * - 크기는 zip 중앙 디렉터리에 적힌 값으로 먼저 보고(라이브러리도 이 값을 믿는다),
 * - 적힌 값보다 실제로 더 풀리는지 항목마다 상한을 걸고 풀어 본다(적힌 값을 속인 파일).
 * 디렉터리를 못 읽는 깨진 파일은 여기서 판정하지 않고 라이브러리에 맡긴다(예전 실패 문구 그대로).
 */

const MB = 1024 * 1024;

export const ZIP_MAX_ENTRIES = 5000;
/** 모든 항목(그림 포함)을 푼 크기 합 */
export const ZIP_MAX_TOTAL_BYTES = 300 * MB;
/** 라이브러리가 읽어 객체로 만드는 XML 항목의 합 — 첨부의 엑셀·파워포인트(XML 1MB에 약 40~50MB), 양식 */
export const ZIP_MAX_XML_BYTES = 16 * MB;
/** 첨부 읽기의 워드(mammoth, XML 1MB에 약 80MB)·한글 HWPX(본문과 표를 두 번 읽어 약 70MB)는 따로 낮게 */
export const ZIP_MAX_XML_BYTES_HEAVY = 12 * MB;

const XML_ENTRY = /\.(xml|rels|hpf)$/i;

export interface ZipEntryInfo {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
  zip64: boolean;
}

/** 중앙 디렉터리를 읽는다. zip이 아니거나 디렉터리를 못 찾으면 null */
export function zipEntries(bytes: Buffer): ZipEntryInfo[] | null {
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) return null;
  const from = Math.max(0, bytes.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= from; i -= 1) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = bytes.readUInt16LE(eocd + 10);
  const cdOffset = bytes.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    return [{ name: '', method: 0, compressedSize: 0, size: 0, localOffset: 0, zip64: true }];
  }
  const out: ZipEntryInfo[] = [];
  let p = cdOffset;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > bytes.length || bytes.readUInt32LE(p) !== 0x02014b50) return null;
    const method = bytes.readUInt16LE(p + 10);
    const compressedSize = bytes.readUInt32LE(p + 20);
    const size = bytes.readUInt32LE(p + 24);
    const nameLen = bytes.readUInt16LE(p + 28);
    const extraLen = bytes.readUInt16LE(p + 30);
    const commentLen = bytes.readUInt16LE(p + 32);
    const localOffset = bytes.readUInt32LE(p + 42);
    const name = bytes.toString('utf8', p + 46, Math.min(bytes.length, p + 46 + nameLen));
    out.push({
      name,
      method,
      compressedSize,
      size,
      localOffset,
      zip64: compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff,
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** 풀린 크기가 상한을 넘을 때의 안내 — HWP 5.0 본문(zip 아님)도 같은 문구를 쓴다(크기를 모르면 숫자 없이) */
export const unpackedTooBigMessage = (bytes?: number) =>
  `파일을 풀면 너무 커서${bytes === undefined ? '' : `(${Math.ceil(bytes / MB)}MB)`} 읽지 않았습니다. 내용을 나눠 올려 주세요.`;

export const ZIP_SIZE_MISMATCH_MESSAGE =
  '압축 안 항목이 적힌 크기보다 크게 풀려 읽지 않았습니다. 손상되었거나 조작된 파일일 수 있습니다.';

/** 걸리면 사람이 읽을 까닭(한국어), 괜찮거나 판정할 수 없으면 null */
export function zipLimitProblem(bytes: Buffer, opts: { maxXmlBytes?: number } = {}): string | null {
  const entries = zipEntries(bytes);
  if (!entries) return null;
  if (entries.some((e) => e.zip64)) return unpackedTooBigMessage(4096 * MB);
  if (entries.length > ZIP_MAX_ENTRIES) return `압축 안 항목이 너무 많아(${entries.length.toLocaleString('ko-KR')}개) 읽지 않았습니다.`;

  let total = 0;
  let xml = 0;
  for (const e of entries) {
    total += e.size;
    if (XML_ENTRY.test(e.name)) xml += e.size;
  }
  if (total > ZIP_MAX_TOTAL_BYTES) return unpackedTooBigMessage(total);
  if (xml > (opts.maxXmlBytes ?? ZIP_MAX_XML_BYTES)) return unpackedTooBigMessage(xml);

  // 적힌 크기를 속였는지 — 적힌 만큼만 풀리게 상한을 건다. 압축이 깨진 것은 라이브러리에 맡긴다
  for (const e of entries) {
    if (e.method !== 8 || e.compressedSize === 0) continue;
    const at = e.localOffset;
    if (at + 30 > bytes.length || bytes.readUInt32LE(at) !== 0x04034b50) continue;
    const start = at + 30 + bytes.readUInt16LE(at + 26) + bytes.readUInt16LE(at + 28);
    const end = Math.min(bytes.length, start + e.compressedSize);
    if (start >= end) continue;
    try {
      inflateRawSync(bytes.subarray(start, end), { maxOutputLength: Math.max(e.size, 1) });
    } catch (err) {
      if ((err as { code?: string })?.code === 'ERR_BUFFER_TOO_LARGE') return ZIP_SIZE_MISMATCH_MESSAGE;
    }
  }
  return null;
}
