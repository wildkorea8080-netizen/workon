'use client';

import { useEffect, useRef, useState } from 'react';
import { scanPii, piiFindingsText } from '@/lib/pii-scan';
import {
  fileKind, sniff, kindProblem, hwp5SectionText, xmlTexts, rankPassages, labReport,
  type LabFileResult, type LabKind, type Passage,
} from '@/lib/local-folder-lab/spec';

/**
 * 로컬 폴더 참조(C1)의 사전 시험 화면(2026-12-25) — **제품 기능이 아니라 버리는 화면**이다.
 * 직원이 고른 PC 폴더를 브라우저에서 읽는 일이 웹으로 되는지 잰다: 폴더 고르기와 허용 기억, 한글·PDF·엑셀·워드 읽기,
 * 개인정보가 든 파일 빼기, 파일 많은 폴더를 훑는 시간, 문서 보안 프로그램(DRM)이 암호화한 파일.
 * 이 화면은 아무것도 서버로 보내지 않는다(읽기·검사·고르기 모두 이 브라우저 안). /my 아래라 로그인한 사람만 열린다.
 */
const MAX_FILES = 3000;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_CHARS = 200_000;
const MAX_PDF_PAGES = 300;
const DB_NAME = 'workon-local-folder-test';

/** 이 화면이 스스로 가른 까닭(한국어) — 라이브러리의 오류 글은 화면·결과 글에 싣지 않는다 */
class LabError extends Error {}
const whyFailed = (e: unknown): string => (e instanceof LabError ? e.message : `읽다 실패(${String((e as { name?: unknown })?.name ?? '오류').slice(0, 30)})`);

type Row = LabFileResult & { name: string; pii?: string };
type Doc = { name: string; text: string };

/* eslint-disable @typescript-eslint/no-explicit-any */
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handles');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function saveHandle(handle: unknown): Promise<boolean> {
  try {
    const db = await idb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'folder');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch { return false; }
}
async function loadHandle(): Promise<any | null> {
  try {
    const db = await idb();
    return await new Promise((resolve) => {
      const req = db.transaction('handles').objectStore('handles').get('folder');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch { return null; }
}

/** 폴더 아래 파일을 모은다(숨김·시스템 폴더는 건너뜀) */
async function walk(dir: any, out: { name: string; handle: any }[], skipped: { n: number }, depth = 0, prefix = ''): Promise<void> {
  if (depth > 8) return;
  for await (const [name, handle] of dir.entries()) {
    if (out.length >= MAX_FILES) return;
    if (name.startsWith('.') || name.startsWith('~$')) continue;
    if (handle.kind === 'directory') await walk(handle, out, skipped, depth + 1, `${prefix}${name}/`);
    else if (fileKind(name)) out.push({ name: `${prefix}${name}`, handle });
    else skipped.n += 1;
  }
}

let pdfLib: Promise<any> | null = null;
/** 서버가 쓰는 것과 같은 pdf.js(1.10)를 정적 파일로 불러온다 — 새 의존성을 더하지 않으려고 */
function loadPdfJs(): Promise<any> {
  pdfLib ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/lab/pdfjs/pdf.js';
    s.onload = () => {
      const lib = (window as any)['pdfjs-dist/build/pdf'] ?? (window as any).pdfjsDistBuildPdf;
      if (!lib) { reject(new LabError('PDF 읽개를 불러오지 못함')); return; }
      (lib.PDFJS ?? lib).workerSrc = '/lab/pdfjs/pdf.worker.js';
      resolve(lib);
    };
    s.onerror = () => reject(new LabError('PDF 읽개를 불러오지 못함'));
    document.head.appendChild(s);
  });
  return pdfLib;
}

async function readPdf(bytes: Uint8Array): Promise<string> {
  const lib = await loadPdfJs();
  const task = lib.getDocument({ data: bytes });
  const doc = await (task.promise ?? task);
  const parts: string[] = [];
  let total = 0;
  for (let p = 1; p <= Math.min(doc.numPages, MAX_PDF_PAGES) && total < MAX_CHARS; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const text = (content.items as { str?: string }[]).map((i) => i.str ?? '').join(' ');
    parts.push(text);
    total += text.length;
  }
  try { await doc.destroy?.(); } catch { /* 읽은 글은 이미 있다 */ }
  return parts.join('\n\n');
}

async function zipTexts(bytes: Uint8Array, pick: (path: string) => boolean, tag: string, paraEnd: string | null): Promise<string> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(bytes);
  const paths = Object.keys(zip.files).filter(pick).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const out: string[] = [];
  for (const path of paths) {
    const xml = await zip.files[path].async('string');
    if (paraEnd) for (const para of xml.split(paraEnd)) { const t = xmlTexts(para, tag).join(''); if (t) out.push(t); }
    else out.push(xmlTexts(xml, tag).join('\n'));
  }
  return out.join('\n');
}

async function readHwp5(bytes: Uint8Array): Promise<string> {
  const CFB = await import('cfb');
  const { inflateRaw } = await import('pako');
  const cfb = CFB.read(bytes, { type: 'array' });
  const header = CFB.find(cfb, 'FileHeader')?.content as Uint8Array | undefined;
  if (!header || header.length < 40) throw new LabError('한글 파일 머리를 읽지 못함');
  const flags = header[36];
  if (flags & 2) throw new LabError('암호가 걸린 문서');
  if (flags & 4) throw new LabError('배포용 문서');
  const out: string[] = [];
  for (let n = 0; n < 512; n += 1) {
    const entry = CFB.find(cfb, `Root Entry/BodyText/Section${n}`) ?? CFB.find(cfb, `BodyText/Section${n}`);
    if (!entry?.content) break;
    const raw = Uint8Array.from(entry.content as ArrayLike<number>);
    out.push(hwp5SectionText(flags & 1 ? inflateRaw(raw) : raw));
  }
  return out.join('');
}

function decodeText(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('euc-kr').decode(bytes); }
}

async function readOne(kind: LabKind, bytes: Uint8Array): Promise<string> {
  const actual = sniff(bytes.subarray(0, 8));
  switch (kind) {
    case 'txt': case 'csv': return decodeText(bytes);
    case 'pdf': return readPdf(bytes);
    case 'hwp': return actual === 'zip' ? zipTexts(bytes, (p) => /^Contents\/section\d+\.xml$/i.test(p), 'hp:t', '</hp:p>') : readHwp5(bytes);
    case 'hwpx': return zipTexts(bytes, (p) => /^Contents\/section\d+\.xml$/i.test(p), 'hp:t', '</hp:p>');
    case 'docx': return zipTexts(bytes, (p) => p === 'word/document.xml', 'w:t', '</w:p>');
    case 'pptx': return zipTexts(bytes, (p) => /^ppt\/slides\/slide\d+\.xml$/.test(p), 'a:t', '</a:p>');
    case 'xlsx': return zipTexts(bytes, (p) => p === 'xl/sharedStrings.xml', 't', '</si>');
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export default function LocalFolderTestPage() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [remembered, setRemembered] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [walkMs, setWalkMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Passage[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const docs = useRef<Doc[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saved = useRef<any>(null);

  useEffect(() => {
    setSupported(typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function');
    void loadHandle().then(async (h) => {
      if (!h) return;
      saved.current = h;
      setFolder(h.name ?? null);
      try { setRemembered(await h.queryPermission({ mode: 'read' })); } catch { setRemembered('확인 못 함'); }
    });
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scan = async (dir: any) => {
    setBusy(true); setError(null); setRows([]); setHits(null); docs.current = [];
    try {
      const files: { name: string; handle: { getFile: () => Promise<File> } }[] = [];
      const skip = { n: 0 };
      const t0 = performance.now();
      await walk(dir, files, skip);
      setWalkMs(performance.now() - t0);
      setSkipped(skip.n);
      const out: Row[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const { name, handle } = files[i];
        const kind = fileKind(name)!;
        if (i % 5 === 0) { setProgress(`${i + 1} / ${files.length} 읽는 중`); await new Promise((r) => setTimeout(r)); }
        const started = performance.now();
        let row: Row = { name, kind, status: 'failed', chars: 0, ms: 0, bytes: 0 };
        try {
          const file = await handle.getFile();
          row.bytes = file.size;
          if (file.size > MAX_BYTES) row = { ...row, status: 'skipped', reason: '20MB 넘음' };
          else {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const problem = kindProblem(kind, sniff(bytes.subarray(0, 8)));
            if (problem) row = { ...row, status: 'mismatch', reason: problem };
            else {
              const text = (await readOne(kind, bytes)).slice(0, MAX_CHARS);
              const findings = scanPii(text);
              if (findings.length > 0) row = { ...row, status: 'pii', chars: text.length, pii: piiFindingsText(findings) };
              else { row = { ...row, status: 'read', chars: text.trim().length }; if (text.trim()) docs.current.push({ name, text }); }
            }
          }
        } catch (e) {
          row = { ...row, status: 'failed', reason: whyFailed(e) };
        }
        row.ms = performance.now() - started;
        out.push(row);
      }
      setRows(out);
      setProgress(null);
    } catch (e) {
      setError(`폴더를 읽지 못했습니다 — ${whyFailed(e)}`);
    } finally { setBusy(false); setProgress(null); }
  };

  const pick = async () => {
    setError(null);
    try {
      const dir = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<unknown> }).showDirectoryPicker({ mode: 'read' });
      saved.current = dir;
      setFolder((dir as { name?: string }).name ?? null);
      const kept = await saveHandle(dir);
      setRemembered(kept ? 'granted' : '이 브라우저는 폴더를 기억하지 못함');
      await scan(dir);
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') setError('폴더를 고르지 못했습니다 — 브라우저나 기관 PC 정책이 막았을 수 있습니다.');
    }
  };

  const reopen = async () => {
    const h = saved.current;
    if (!h) return;
    setError(null);
    try {
      const state = await h.requestPermission({ mode: 'read' });
      setRemembered(state);
      if (state === 'granted') await scan(h);
    } catch { setError('저장해 둔 폴더를 다시 열지 못했습니다.'); }
  };

  const report = labReport({ userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent, pickerSupported: supported === true, permissionRemembered: remembered, skipped, walkMs, files: rows });
  const copy = async () => {
    try { await navigator.clipboard.writeText(report); setCopied('복사했습니다.'); }
    catch { setCopied('복사하지 못했습니다 — 아래 글을 직접 골라 복사해 주세요.'); }
  };
  const problems = rows.filter((r) => r.status !== 'read' || r.chars === 0).slice(0, 40);
  const label: Record<Row['status'], string> = { read: '글 없음(스캔본일 수 있음)', pii: '개인정보 — 참고 안 함', mismatch: '형식 다름', failed: '읽다 실패', skipped: '안 읽음' };

  return (
    <div className="mx-auto max-w-4xl px-5 py-9 text-[15px] text-slate-800">
      <h1 className="text-2xl font-bold">내 PC 폴더 읽기 — 시험 화면</h1>
      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        제품 기능이 아니라 되는지 확인하려는 시험 화면입니다. 고른 폴더의 파일은 <b>이 브라우저 안에서만</b> 읽고 검사하며, 이 화면은 파일 이름·내용을 어디로도 보내지 않습니다.
        아래 &lsquo;결과 글&rsquo;에도 파일 이름과 내용은 없습니다(종류·수·시간만).
      </p>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">1. 폴더 고르기</h2>
        {supported === false && <p role="alert" className="mt-2 text-sm text-red-700">이 브라우저는 폴더 고르기를 지원하지 않습니다(엣지·크롬·웨일 최신판에서 열어 주세요). 그래도 아래 결과 글을 복사해 알려 주세요.</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void pick()} disabled={busy || supported !== true} className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40">폴더 고르기</button>
          {saved.current && remembered !== null && (
            <button type="button" onClick={() => void reopen()} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-40">저장해 둔 폴더 다시 열기</button>
          )}
          {folder && <span className="text-sm text-slate-600">폴더: {folder}</span>}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          다시 열었을 때 허용 상태: <b>{remembered ?? '저장해 둔 폴더 없음'}</b> — 폴더를 한 번 고른 뒤 이 탭을 닫고 다시 열어 이 값이 무엇인지 봐 주세요(granted면 다시 묻지 않음, prompt면 단추를 눌러 다시 허용).
        </p>
        {progress && <p role="status" className="mt-2 text-sm text-ws-accent-text">{progress}</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">2. 결과 글 <span className="text-xs font-normal text-slate-500">— 복사해서 알려 주세요</span></h2>
        <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700">{report}</pre>
        <div className="mt-2 flex items-center gap-3">
          <button type="button" onClick={() => void copy()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">결과 글 복사</button>
          {copied && <span role="status" className="text-xs text-slate-600">{copied}</span>}
        </div>
        {problems.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-600">읽지 못했거나 뺀 파일 {problems.length}개 보기(이 화면에만 보입니다)</summary>
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {problems.map((r) => <li key={r.name} className="break-all">{r.name} — {label[r.status]}{r.reason ? ` · ${r.reason}` : ''}{r.pii ? ` · ${r.pii}` : ''}</li>)}
            </ul>
          </details>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">3. 관련 부분 고르기 <span className="text-xs font-normal text-slate-500">— 읽은 파일에서 질문 낱말이 든 문단을 찾습니다(AI를 부르지 않습니다)</span></h2>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const t0 = performance.now(); const found = rankPassages(docs.current, query, 5); setHits(found); setSearchNote(`읽은 파일 ${docs.current.length}개에서 ${Math.round(performance.now() - t0)}ms`); }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="예: 국외 출장 여비" aria-label="찾을 말" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={rows.length === 0} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-40">찾기</button>
        </form>
        {searchNote && <p role="status" className="mt-2 text-xs text-slate-500">{searchNote}</p>}
        {hits && hits.length === 0 && <p className="mt-3 text-sm text-slate-600">맞는 문단을 찾지 못했습니다.</p>}
        {hits && hits.length > 0 && (
          <ul className="mt-3 space-y-2">
            {hits.map((h, i) => (
              <li key={`${h.name}-${i}`} className="rounded-lg border border-slate-200 p-3 text-sm">
                <p className="text-xs font-medium text-ws-accent-text">내 PC 파일 · {h.name}</p>
                <p className="mt-1 whitespace-pre-wrap text-slate-700">{h.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
