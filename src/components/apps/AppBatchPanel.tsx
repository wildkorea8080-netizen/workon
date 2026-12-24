'use client';

import Link from 'next/link';
import { batchProgress } from '@/lib/apps/batch-progress';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { APP_MAX_FILES, renderAppInput, type AppDefinition } from '@/lib/apps/definition';
import { estimateAppCalls } from '@/lib/apps/call-estimate';
import {
  BATCH_EXPECT_HEADERS, BATCH_FILE_ROWS_MISMATCH, BATCH_MAX_FILES, BATCH_MAX_ROWS, BATCH_NAME_MAX, BATCH_ROWS_CEILING, BATCH_STATUS_LABELS, batchAgreementSummary, pairRowsWithFiles, parseBatchTable, type BatchView,
} from '@/lib/apps/batch-spec';
import AppBatchItems from './AppBatchItems';

/** 목록 한 줄의 AI 채점(0125) 꼴 — 채점한 줄이 없으면 빈 글 */
export function batchJudgeSummary(b: Pick<BatchView, 'judge' | 'judgeCorrect' | 'judgePartial' | 'judgeIncorrect' | 'judgeErrors'>): string {
  if (!b.judge) return '';
  const judged = (b.judgeCorrect ?? 0) + (b.judgePartial ?? 0) + (b.judgeIncorrect ?? 0);
  if (!judged && !b.judgeErrors) return ' · AI 채점 기다림';
  return ` · AI 채점 맞음 ${b.judgeCorrect ?? 0}/${judged}${b.judgePartial ? ` · 일부 ${b.judgePartial}` : ''}${b.judgeIncorrect ? ` · 틀림 ${b.judgeIncorrect}` : ''}${b.judgeErrors ? ` · 못 함 ${b.judgeErrors}` : ''}`;
}
import { ATTACHMENT_ACCEPT } from '@/lib/attachments/limits';
import { uploadAttachment } from '@/lib/attachments/upload-client';

const kst = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }) : '—');

/** 붙인 표를 미리 보기 — 줄마다 앱 규칙(서버와 같은 `renderAppInput`)으로 검사하고, 많으면 AI 호출 수를 더한다 */
export function previewBatch(definition: AppDefinition, text: string, documentCount = 0): { ok: true; rows: Record<string, string>[]; expects: string[]; maxCalls: number } | { ok: false; errors: string[] } {
  const parsed = parseBatchTable(text, definition.fields);
  if (!parsed.ok) return parsed;
  const errors: string[] = [];
  let maxCalls = 0;
  parsed.rows.forEach((row, i) => {
    const checked = renderAppInput(definition, row);
    if (!checked.ok) errors.push(`${i + 1}번째 줄: ${checked.message}`);
    else maxCalls += estimateAppCalls(definition, checked.inputs, documentCount).max;
  });
  return errors.length ? { ok: false, errors: errors.slice(0, 10) } : { ok: true, rows: parsed.rows, expects: parsed.expects, maxCalls };
}

/**
 * 파일마다 한 건(2026-11-10) 미리 보기 — 표가 비면 모든 파일에 빈 입력 한 줄, 표는 한 줄(모든 파일에 같은 입력)이거나 파일 수와 같은 줄.
 * 줄마다 앱 규칙으로 검사하고, 파일 하나씩 붙인 실행의 많으면 AI 호출 수를 더한다
 */
export function previewFileBatch(definition: AppDefinition, text: string, fileCount: number, documentCount = 0): { ok: true; rows: Record<string, string>[]; expects: string[]; maxCalls: number } | { ok: false; errors: string[] } {
  if (fileCount < 1) return { ok: false, errors: ['파일을 하나 이상 올려 주세요.'] };
  if (1 + documentCount > APP_MAX_FILES) return { ok: false, errors: [BATCH_FILE_DOCUMENTS_TOO_MANY] };
  let rows: Record<string, string>[] = [{}];
  let expects: string[] = [''];
  if (text.trim()) {
    const parsed = parseBatchTable(text, definition.fields);
    if (!parsed.ok) return parsed;
    rows = parsed.rows;
    expects = parsed.expects;
  }
  if (!pairRowsWithFiles(rows, fileCount)) return { ok: false, errors: [BATCH_FILE_ROWS_MISMATCH] };
  const errors: string[] = [];
  const checked: Record<string, string>[] = [];
  rows.forEach((row, i) => {
    const r = renderAppInput(definition, row);
    if (!r.ok) errors.push(text.trim() ? `${i + 1}번째 줄: ${r.message}` : `입력 표를 채워 주세요 — ${r.message}`);
    else checked.push(r.inputs);
  });
  if (errors.length) return { ok: false, errors: errors.slice(0, 10) };
  const paired = pairRowsWithFiles(checked, fileCount)!;
  return { ok: true, rows, expects, maxCalls: paired.reduce((sum, inputs) => sum + estimateAppCalls(definition, inputs, 1 + documentCount).max, 0) };
}

/** 파일마다 한 건은 실행마다 파일 하나 + 고른 문서 — 합쳐 앱 파일 상한까지 */
export const BATCH_FILE_DOCUMENTS_TOO_MANY = `파일마다 한 건은 줄마다 파일 하나에 문서함 문서를 ${APP_MAX_FILES - 1}개까지 함께 씁니다 — 위 '참고 파일'에서 고른 문서를 줄여 주세요.`;
/** 고른 문서함 문서를 줄마다 함께 쓴다는 안내(0131) */
export function batchDocumentsNote(count: number): string {
  return `문서함에서 고른 문서 ${count}개를 줄마다 함께 씁니다 — 실행할 때마다 지금 근거 판으로 읽고(시행일이 지난 새 판이 있으면 새 판), 문서가 지워지면 일괄 실행을 멈춥니다. 문서는 위 '참고 파일'에서 바꿉니다.`;
}

type BatchUpload = { key: string; name: string; state: 'uploading' | 'ready' | 'failed'; id?: string; message?: string };

/**
 * 입력형 앱 일괄 실행(0077) — 엑셀에서 복사한 표(첫 줄 = 입력 항목 이름)나 CSV를 붙이면 줄마다 이 앱을 실행하고 결과를 엑셀로 받는다.
 * 실행은 서버가 5분마다 몇 줄씩(손 실행·예약과 같은 권한·한도·사용 기록). 파일이 꼭 필요한 앱은 일괄 실행할 수 없다
 */
export const BATCH_LIST_UNREAD = '일괄 실행 목록을 지금 불러오지 못했습니다 — 만든 일괄 실행은 그대로 돌고 있습니다. 다시 만들지 말고 잠시 뒤 화면을 새로 고쳐 주세요.';
/** 만든 직후의 알림 — 목록을 못 읽어도 만들어졌다는 것을 알 수 있게 */
export function batchCreatedNotice(lines: number): string {
  return `일괄 실행을 만들었습니다(${lines}줄). 약 5분 안에 차례로 실행됩니다 — 같은 내용으로 다시 만들지 마세요.`;
}

export default function AppBatchPanel({ agentId, agentName, definition, disabled, documentIds = [] }: { agentId: string; agentName: string; definition: AppDefinition; disabled?: boolean; /** 실행 화면에서 문서함에서 고른 문서(0131) — 줄마다 함께 쓴다 */ documentIds?: string[] }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  /** AI 채점(0125) — 기대 답 칸이 있을 때만 고른다 */
  const [judge, setJudge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [batches, setBatches] = useState<BatchView[]>([]);
  // 방금 만든 것·목록을 못 읽은 것(2026-11-20) — 예전엔 만든 뒤 목록 읽기에 실패하면 입력만 지워지고 아무것도 보이지 않아,
  // 실패한 줄 알고 다시 만들면 같은 일괄 실행이 두 번 돌았다(사용량도 두 번). 만든 것은 목록과 따로 알린다
  const [created, setCreated] = useState<string | null>(null);
  const [listUnread, setListUnread] = useState(false);
  /** 줄별 결과·사람 판정(0126)을 펼친 묶음 */
  const [itemsOpen, setItemsOpen] = useState<string | null>(null);
  const acceptsFiles = Boolean(definition.attachments);
  // 파일 필수 앱도 문서함 문서를 고르면 표로 여러 건(0131)
  const filesOnly = Boolean(definition.attachments?.required) && !documentIds.length;
  const [modeChoice, setMode] = useState<'table' | 'files'>(definition.attachments?.required ? 'files' : 'table');
  const mode: 'table' | 'files' = filesOnly ? 'files' : modeChoice;
  const [uploads, setUploads] = useState<BatchUpload[]>([]);
  const readyIds = uploads.filter((u) => u.state === 'ready' && u.id).map((u) => u.id!);
  const uploading = uploads.some((u) => u.state === 'uploading');
  const preview = useMemo(() => {
    if (mode === 'files') return uploads.length ? previewFileBatch(definition, text, readyIds.length, documentIds.length) : null;
    return text.trim() ? previewBatch(definition, text, documentIds.length) : null;
  }, [definition, text, mode, uploads.length, readyIds.length, documentIds.length]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/apps/batches?agent=${encodeURIComponent(agentId)}`);
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) { setBatches(body.data); setListUnread(false); }
      else setListUnread(true);
    } catch { setListUnread(true); }
  }, [agentId]);
  useEffect(() => { if (open) void load(); }, [open, load]);
  // 실행 중인 일괄 실행이 있으면 30초마다 다시 읽는다
  useEffect(() => {
    if (!open || !batches.some((b) => b.status === 'running')) return;
    const timer = setTimeout(() => void load(), 30_000);
    return () => clearTimeout(timer);
  }, [open, batches, load]);

  async function submit() {
    if (busy || !preview?.ok) return;
    setBusy(true); setError(null); setErrors([]); setCreated(null);
    try {
      // 기대 핵심어 칸이 있을 때만 싣는다(0088 — 줄마다 결과에 핵심어가 모두 있는지 실행기가 잰다)
      const withExpect = preview.expects.some(Boolean);
      const payload = { agent_id: agentId, name: name.trim() || undefined, rows: preview.rows, ...(withExpect ? { expects: preview.expects, ...(judge ? { judge: true } : {}) } : {}), ...(mode === 'files' ? { attachment_ids: readyIds } : {}), ...(documentIds.length ? { document_ids: documentIds } : {}) };
      const res = await fetch('/api/apps/batches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) { setError(body?.error?.message ?? '일괄 실행을 만들지 못했습니다.'); setErrors(body?.error?.details?.errors ?? []); }
      else {
        const lines = mode === 'files' ? readyIds.length : preview.rows.length;
        setCreated(batchCreatedNotice(lines));
        setText(''); setName(''); setUploads([]); setJudge(false); await load();
      }
    } finally { setBusy(false); }
  }
  async function addFiles(list: FileList) {
    const room = BATCH_MAX_FILES - uploads.length;
    const picked = Array.from(list).slice(0, Math.max(0, room));
    if (list.length > picked.length) setError(`파일은 ${BATCH_MAX_FILES}개까지 올릴 수 있습니다.`);
    for (const file of picked) {
      const key = `${Date.now()}-${Math.random()}`;
      setUploads((u) => [...u, { key, name: file.name, state: 'uploading' }]);
      const result = await uploadAttachment(file, () => {});
      setUploads((u) => u.map((x) => (x.key !== key ? x : result.ok
        ? (result.attachment.status === 'ready' ? { ...x, state: 'ready', id: result.attachment.id } : { ...x, state: 'failed', id: result.attachment.id, message: result.attachment.error ?? '읽지 못했습니다.' })
        : { ...x, state: 'failed', message: result.message })));
    }
  }
  function removeUpload(item: BatchUpload) {
    setUploads((u) => u.filter((x) => x.key !== item.key));
    if (item.id) void fetch(`/api/attachments/${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch(() => {});
  }
  async function cancel(batch: BatchView) {
    if (!window.confirm(`'${batch.name}'을(를) 그만둘까요? 기다리던 줄은 실행하지 않습니다(이미 실행 중인 줄은 끝까지 갑니다).`)) return;
    const res = await fetch(`/api/apps/batches/${encodeURIComponent(batch.id)}`, { method: 'DELETE' });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.ok) setError(body?.error?.message ?? '그만두지 못했습니다.');
    await load();
  }
  async function retryUnfinished(batch: BatchView) {
    if (!window.confirm(`'${batch.name}'에서 마치지 못한 ${batch.failed + batch.skipped}줄(실패·건너뜀)로 새 일괄 실행을 만들까요? 지금 앱 설정으로 다시 실행합니다(줄마다 AI 사용량이 듭니다).`)) return;
    setError(null); setErrors([]);
    const res = await fetch(`/api/apps/batches/${encodeURIComponent(batch.id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'retry_unfinished' }) });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.ok) { setError(body?.error?.message ?? '다시 실행하지 못했습니다.'); setErrors(body?.error?.details?.errors ?? []); }
    else if (body.data?.skippedFiles) setError(`파일마다 한 건의 줄 ${body.data.skippedFiles}개는 빼고 만들었습니다(파일을 다시 올려 실행해 주세요).`);
    await load();
  }
  async function readFile(file: File) {
    if (file.size > 400_000) { setError('CSV 파일이 너무 큽니다(400KB까지).'); return; }
    setText(await file.text());
  }

  const header = definition.fields.map((f) => f.label).join('\t');
  return (
    <section className="mt-6 border-t pt-5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="text-sm font-semibold text-ws-accent-text">{open ? '▾' : '▸'} 여러 건 한 번에 실행(일괄 실행)</button>
      {open && (
        <div className="mt-3 space-y-3">
          {acceptsFiles && (
            <div role="radiogroup" aria-label="일괄 실행 방식" className="flex gap-4 text-xs">
              {!filesOnly && <label className="flex items-center gap-1"><input type="radio" checked={mode === 'table'} onChange={() => setMode('table')} />표로 여러 건</label>}
              <label className="flex items-center gap-1"><input type="radio" checked={mode === 'files'} onChange={() => setMode('files')} />파일마다 한 건</label>
            </div>
          )}
          {documentIds.length > 0 && <p role="note" aria-label="일괄 실행 문서" className="rounded-lg bg-teal-50 p-2 text-xs leading-5 text-teal-900">{batchDocumentsNote(documentIds.length)}</p>}
          {mode === 'table' ? (
            <p className="text-xs leading-5 text-slate-500">
              엑셀에서 표를 복사해 붙이거나 CSV 파일을 고르세요. <strong>첫 줄은 입력 항목 이름</strong>({definition.fields.map((f) => f.label).join(', ')})이고 아래로 한 줄에 한 건, {BATCH_MAX_ROWS}줄까지입니다(기관 관리자가 상한을 늘렸으면 {BATCH_ROWS_CEILING}줄까지).
              줄마다 이 앱을 한 번씩 실행해(지금 판·지금 권한) 결과를 엑셀로 모아 줍니다. 서버가 5분마다 몇 줄씩 처리하므로 줄이 많으면 시간이 걸립니다(창을 닫아도 이어 가고, 모두 마치거나 멈추면 메일로 한 번 알립니다). 줄마다 AI 사용량이 듭니다. 기관이 한 번의 줄 수 상한을 낮춰 두었으면 그 줄 수까지입니다.
              <br />앱 답변을 재 보려면 <strong>{BATCH_EXPECT_HEADERS[0]}</strong> 칸을 더하세요(쉼표로 나눈 낱말들) — 줄마다 결과에 그 낱말이 모두 들어 있는지 세어 목록·엑셀에 보입니다(AI를 더 부르지 않음).
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs leading-5 text-slate-500">
                파일을 {BATCH_MAX_FILES}개까지 올리면 <strong>파일 하나마다 이 앱을 한 번씩</strong> 실행합니다(파일은 실행 때까지 서버에 따로 보관하고, 일괄 실행이 끝나면 지웁니다).
                입력 항목은 아래 표에 <strong>한 줄</strong>(모든 파일에 같은 입력)이나 <strong>파일 수와 같은 줄</strong>(올린 순서대로 짝)로 넣고, 입력이 필요 없으면 비워 두세요.
              </p>
              <input aria-label="일괄 실행 파일" type="file" multiple accept={ATTACHMENT_ACCEPT} disabled={disabled || busy || uploads.length >= BATCH_MAX_FILES} onChange={(e) => { const f = e.target.files; if (f?.length) void addFiles(f); e.target.value = ''; }} className="max-w-full text-xs" />
              {uploads.length > 0 && (
                <ol className="space-y-1 text-xs">
                  {uploads.map((u, i) => (
                    <li key={u.key} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2 py-1">
                      <span className="min-w-0 truncate">{i + 1}. {u.name}</span>
                      <span className={u.state === 'failed' ? 'text-red-700' : 'text-slate-500'}>{u.state === 'uploading' ? '올리는 중…' : u.state === 'ready' ? '읽음' : `못 읽음${u.message ? ` — ${u.message}` : ''}`}</span>
                      <button type="button" onClick={() => removeUpload(u)} disabled={u.state === 'uploading'} className="text-slate-500 underline disabled:opacity-40">빼기</button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          <button type="button" onClick={() => setText(`${header}\n`)} className="text-xs text-ws-accent-text underline">머리글 넣기</button>
          <textarea aria-label="일괄 실행 표" value={text} disabled={disabled || busy} onChange={(e) => setText(e.target.value)} rows={6} placeholder={`${header}\n…`} className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs" />
          <div className="flex flex-wrap items-center gap-3">
            {mode === 'table' && <input aria-label="CSV 파일" type="file" accept=".csv,.tsv,.txt,text/csv" disabled={disabled || busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ''; }} className="max-w-full text-xs" />}
            <input aria-label="일괄 실행 이름" value={name} maxLength={BATCH_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={`이름(선택) — 기본 '${agentName} 일괄 실행'`} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
          </div>
          {preview && (preview.ok
            ? <p role="status" className="text-xs text-slate-700">{mode === 'files' ? `파일 ${readyIds.length}개` : `${preview.rows.length}줄`} — 많으면 AI 호출 {preview.maxCalls + (judge && preview.expects.some(Boolean) ? preview.expects.filter(Boolean).length : 0)}번{preview.expects.some(Boolean) ? ` · 기대 핵심어 ${preview.expects.filter(Boolean).length}줄` : ''}{judge && preview.expects.some(Boolean) ? ' (AI 채점 포함)' : ''}</p>
            : <ul role="alert" className="space-y-0.5 text-xs text-red-700">{preview.errors.map((e) => <li key={e}>{e}</li>)}</ul>)}
          {preview?.ok && preview.expects.some(Boolean) && (
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={judge} disabled={disabled || busy} onChange={(e) => setJudge(e.target.checked)} className="mt-0.5" />
              <span>AI 채점(참고) — 기대 답이 있는 줄마다 이 앱의 모델로 결과가 기대 답과 맞는지 맞음·일부·틀림을 매깁니다. 줄마다 AI 호출이 한 번 더 들고 채점자도 틀릴 수 있습니다.</span>
            </label>
          )}
          <button type="button" disabled={disabled || busy || uploading || !preview?.ok} onClick={() => void submit()} className="rounded-xl bg-ws-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? '만드는 중…' : '일괄 실행 시작'}</button>
          {error && <div role="alert" className="text-xs text-red-700"><p>{error}</p>{errors.length > 1 && <ul>{errors.slice(1).map((e) => <li key={e}>{e}</li>)}</ul>}</div>}
          {created && <p role="status" className="text-xs text-emerald-700">{created}</p>}
          {listUnread && <p role="alert" className="text-xs text-amber-700">{BATCH_LIST_UNREAD}{batches.length > 0 ? ' 아래는 앞서 읽은 목록입니다.' : ''}</p>}
          {batches.length > 0 && (
            <ul className="space-y-2 text-xs">
              {batches.map((b) => { const progress = batchProgress(b); return (
                <li key={b.id} className="rounded-lg border border-slate-200 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{b.name}</span>
                    <span className={b.status === 'running' ? 'text-ws-accent-text' : b.status === 'stopped' ? 'text-red-700' : 'text-slate-600'}>{BATCH_STATUS_LABELS[b.status]} · 완료 {b.done}/{b.total}{b.failed ? ` · 실패 ${b.failed}` : ''}{b.skipped ? ` · 건너뜀 ${b.skipped}` : ''}{b.documentCount ? ` · 문서 ${b.documentCount}개` : ''}{b.expectChecked ? ` · 핵심어 맞음 ${b.expectPassed ?? 0}/${b.expectChecked}` : ''}{batchJudgeSummary(b)}{batchAgreementSummary(b.agreement)}</span>
                  </div>
                  {/* 진행 막대(2026-12-25) — 완료·실패·건너뜀·남음. 숫자는 위 글 그대로 */}
                  <div role="progressbar" aria-label={`${b.name} 진행`} aria-valuemin={0} aria-valuemax={b.total} aria-valuenow={progress.finished} aria-valuetext={progress.label}
                    className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <span className="bg-ws-accent" style={{ width: `${progress.done}%` }} />
                    <span className="bg-red-400" style={{ width: `${progress.failed}%` }} />
                    <span className="bg-slate-300" style={{ width: `${progress.skipped}%` }} />
                  </div>
                  <p className="mt-1 text-slate-500">{kst(b.createdAt)}{b.finishedAt ? ` ~ ${kst(b.finishedAt)}` : ''}{b.stopReason ? ` — ${b.stopReason}` : ''}</p>
                  <div className="mt-1 flex gap-3">
                    {(b.done > 0 || b.failed > 0) && <Link href={`/api/apps/batches/${encodeURIComponent(b.id)}/export`} prefetch={false} className="text-ws-accent-text underline">결과 엑셀</Link>}
                    {b.status === 'running' && <button type="button" onClick={() => void cancel(b)} className="text-red-600 underline">그만두기</button>}
                    {b.status !== 'running' && b.failed + b.skipped > 0 && <button type="button" disabled={disabled} onClick={() => void retryUnfinished(b)} className="text-ws-accent-text underline disabled:opacity-40">마치지 못한 줄 다시 실행</button>}
                    {b.done > 0 && <button type="button" aria-expanded={itemsOpen === b.id} onClick={() => setItemsOpen(itemsOpen === b.id ? null : b.id)} className="text-ws-accent-text underline">{itemsOpen === b.id ? '줄별 결과 닫기' : '줄별 결과·사람 판정'}</button>}
                  </div>
                  {itemsOpen === b.id && <AppBatchItems batchId={b.id} fields={definition.fields} onChanged={(next) => setBatches((list) => list.map((x) => (x.id === next.id ? { ...x, ...next } : x)))} />}
                </li>
              ); })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
