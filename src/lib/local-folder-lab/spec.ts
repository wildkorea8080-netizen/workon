/**
 * 로컬 폴더 참조(C1)의 사전 시험 화면이 쓰는 순수 함수(2026-12-25). 잎 파일 — 아무것도 가져오지 않는다(브라우저에서 돈다).
 * 제품 기능이 아니다: 브라우저에서 폴더를 고르고 한글·PDF·엑셀·워드를 읽는 일이 웹으로 되는지 재려고 만든 버리는 코드다.
 * 서버의 읽개(`hwp.ts`·`attachments/reader.ts`)는 node 전용 모듈을 써서 그대로 못 쓴다 — 여기 것은 글만 대강 꺼낸다(표·병합 없음).
 */
export type LabKind = 'hwp' | 'hwpx' | 'pdf' | 'xlsx' | 'docx' | 'pptx' | 'txt' | 'csv';
const KINDS: readonly LabKind[] = ['hwp', 'hwpx', 'pdf', 'xlsx', 'docx', 'pptx', 'txt', 'csv'];

export function fileKind(name: string): LabKind | null {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = name.slice(dot + 1).toLowerCase();
  return (KINDS as readonly string[]).includes(ext) ? (ext as LabKind) : null;
}

export type Sniffed = 'zip' | 'cfb' | 'pdf' | 'other';
/** 파일 앞 바이트로 본 실제 꼴 */
export function sniff(head: Uint8Array): Sniffed {
  if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4) return 'zip';
  if (head.length >= 4 && head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) return 'cfb';
  if (head.length >= 4 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return 'pdf';
  return 'other';
}

/**
 * 확장자와 실제 꼴이 다르면 까닭(같으면 null). 기관 PC의 문서 보안 프로그램(DRM)은 파일을 통째로 암호화해
 * 앞 바이트가 원래 형식이 아니게 된다 — 그런 파일이 몇 개인지가 이 시험이 알려는 것 가운데 하나다.
 */
export function kindProblem(kind: LabKind, actual: Sniffed): string | null {
  if (kind === 'txt' || kind === 'csv') return null;
  if (kind === 'pdf') return actual === 'pdf' ? null : '형식이 다름 — 문서 보안 프로그램으로 암호화됐을 수 있음';
  if (kind === 'hwp') return actual === 'cfb' || actual === 'zip' ? null : '형식이 다름 — 문서 보안 프로그램으로 암호화됐을 수 있음';
  if (actual === 'zip') return null;
  // 오피스 파일이 CFB면 암호가 걸린 문서다(암호를 건 xlsx·docx는 CFB로 싸인다)
  if (actual === 'cfb') return '암호가 걸린 문서(또는 옛 형식)';
  return '형식이 다름 — 문서 보안 프로그램으로 암호화됐을 수 있음';
}

/** HWP 5.0 본문 구역(압축을 푼 바이트)에서 문단 글만 — 레코드 머리 4바이트(태그 10비트·단계 10비트·크기 12비트) */
const HWPTAG_PARA_TEXT = 67;
export function hwp5SectionText(bytes: Uint8Array): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: string[] = [];
  let at = 0;
  while (at + 4 <= bytes.length) {
    const head = view.getUint32(at, true);
    at += 4;
    const tag = head & 0x3ff;
    let size = (head >>> 20) & 0xfff;
    if (size === 0xfff) {
      if (at + 4 > bytes.length) break;
      size = view.getUint32(at, true);
      at += 4;
    }
    if (at + size > bytes.length) break; // 깨진 끝 — 읽은 데까지만
    if (tag === HWPTAG_PARA_TEXT) out.push(paraText(view, at, size), '\n');
    at += size;
  }
  return out.join('');
}

function paraText(view: DataView, start: number, size: number): string {
  const codes: number[] = [];
  const end = start + size - (size % 2);
  for (let i = start; i < end; i += 2) {
    const c = view.getUint16(i, true);
    if (c >= 32) { codes.push(c); continue; }
    if (c === 10 || c === 13) { if (i + 2 < end || c === 10) codes.push(10); continue; }
    if (c === 0) continue;
    if (c === 24) { codes.push(0x2d); continue; }
    if (c >= 25 && c <= 31) { if (c >= 30) codes.push(0x20); continue; }
    // 그 밖의 컨트롤(표·그림·필드·탭 등)은 8칸(16바이트)을 차지한다
    if (c === 9) codes.push(9);
    i += 14;
  }
  // 문단 끝의 줄바꿈 표시(13)는 부르는 쪽이 붙이는 줄바꿈과 겹친다 — 끝의 것은 뗀다
  while (codes.length && codes[codes.length - 1] === 10) codes.pop();
  let s = '';
  for (let i = 0; i < codes.length; i += 8192) s += String.fromCharCode(...codes.slice(i, i + 8192));
  return s;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (_, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e]);

/** `<태그 …>글</태그>`의 글들 — HWPX `hp:t`, 파워포인트 `a:t`, 엑셀 공유 글 `t` */
export function xmlTexts(xml: string, tag: string): string[] {
  const t = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${t}(?:\\s[^>]*)?>([^<]*)</${t}>`, 'g');
  const out: string[] = [];
  for (let m = re.exec(xml); m; m = re.exec(xml)) if (m[1] !== '') out.push(unescapeXml(m[1]));
  return out;
}

export type Passage = { name: string; text: string; score: number };
const PASSAGE_MAX = 600;
/** 질문 낱말(두 글자 이상)이 많이 든 문단을 먼저 — 뜻 검색이 아니라 낱말 맞추기(브라우저에서 되는지만 본다) */
export function rankPassages(docs: readonly { name: string; text: string }[], query: string, k: number): Passage[] {
  const words = [...new Set(query.toLowerCase().split(/\s+/).filter((w) => [...w].length >= 2))];
  if (words.length === 0) return [];
  const hits: Passage[] = [];
  for (const d of docs) {
    for (const para of d.text.split(/\n\s*\n|\n(?=제\d+조)/)) {
      const body = para.trim();
      if (!body) continue;
      const low = body.toLowerCase();
      let score = 0;
      for (const w of words) {
        let n = 0;
        for (let at = low.indexOf(w); at >= 0 && n < 5; at = low.indexOf(w, at + w.length)) n += 1;
        score += n;
      }
      if (score > 0) {
        const cs = [...body];
        hits.push({ name: d.name, text: cs.length > PASSAGE_MAX ? `${cs.slice(0, PASSAGE_MAX).join('')}…` : body, score });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, Math.max(0, k));
}

export type LabFileResult = {
  kind: LabKind;
  /** read 읽음 · pii 개인정보로 뺌 · mismatch 확장자와 꼴이 다름 · failed 읽다 실패 · skipped 너무 큼 */
  status: 'read' | 'pii' | 'mismatch' | 'failed' | 'skipped';
  reason?: string;
  chars: number;
  ms: number;
  bytes: number;
};
export type LabReportInput = {
  userAgent: string;
  pickerSupported: boolean;
  /** 다시 열었을 때 저장해 둔 폴더의 허용 상태 — 저장해 둔 것이 없으면 null */
  permissionRemembered: string | null;
  skipped: number;
  walkMs: number;
  files: readonly LabFileResult[];
};

/** 붙여 넣어 알릴 결과 글 — 파일 이름·내용은 싣지 않는다(종류·수·시간·까닭만) */
export function labReport(r: LabReportInput): string {
  const lines = [
    '[로컬 폴더 시험 결과]',
    `브라우저: ${r.userAgent}`,
    `폴더 고르기: ${r.pickerSupported ? '됨' : '안 됨'}`,
    `다시 열었을 때 허용: ${r.permissionRemembered ?? '저장해 둔 폴더 없음'}`,
    `파일 ${r.files.length}개 · 읽지 않은 형식 ${r.skipped}개 · 훑기 ${Math.round(r.walkMs)}ms · 읽기 ${Math.round(r.files.reduce((n, f) => n + f.ms, 0))}ms`,
  ];
  for (const kind of KINDS) {
    const of = r.files.filter((f) => f.kind === kind);
    if (of.length === 0) continue;
    const read = of.filter((f) => f.status === 'read');
    const empty = read.filter((f) => f.chars === 0).length;
    const parts = [`${kind}: ${of.length}개`, `읽음 ${read.length}${empty ? `(글 없음 ${empty})` : ''}`];
    const count = (s: LabFileResult['status']) => of.filter((f) => f.status === s).length;
    if (count('pii')) parts.push(`개인정보로 뺌 ${count('pii')}`);
    if (count('mismatch')) parts.push(`형식 다름 ${count('mismatch')}`);
    if (count('skipped')) parts.push(`너무 커서 안 읽음 ${count('skipped')}`);
    const failed = of.filter((f) => f.status === 'failed');
    if (failed.length) {
      const by = new Map<string, number>();
      for (const f of failed) by.set(f.reason ?? '까닭 모름', (by.get(f.reason ?? '까닭 모름') ?? 0) + 1);
      parts.push(`실패 ${failed.length}(${[...by].map(([why, n]) => `${why} ${n}`).join(', ')})`);
    }
    const ms = of.reduce((n, f) => n + f.ms, 0);
    const mb = of.reduce((n, f) => n + f.bytes, 0) / 1024 / 1024;
    parts.push(`${Math.round(ms)}ms · ${mb.toFixed(1)}MB`);
    lines.push(parts.join(' · '));
  }
  return lines.join('\n');
}
