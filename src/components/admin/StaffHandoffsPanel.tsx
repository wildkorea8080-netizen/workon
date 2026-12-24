'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyListText, fetchOkJson, requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { latestGate } from '@/lib/latest-request';
import { HANDOFF_LIST_MAX, type HandoffItem } from '@/lib/staff-ask/handoff-spec';

const when = (iso: string) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * 직원이 남긴 질문(2026-12-24, 0145) — 직원 창에서 답이 문서를 인용하지 못했을 때 직원이 남긴 글.
 * 어떤 규정이 비어 있는지 알게 된다. 처리함 표시·지우기(두 번 눌러 확인), 30일 뒤 자동 삭제. 못 읽은 것을 '없음'으로 보이지 않는다
 */
export default function StaffHandoffsPanel() {
  const [items, setItems] = useState<HandoffItem[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [unread, setUnread] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const action = useInFlight();
  const gate = useRef(latestGate());

  const load = useCallback(async () => {
    const seq = gate.current.begin();
    const body = await fetchOkJson<{ data: { items: HandoffItem[]; canManage: boolean } }>('/api/admin/staff-ask/handoffs');
    if (!gate.current.isLatest(seq)) return;
    setLoading(false);
    if (!body) { setUnread(true); setItems([]); return; }
    setUnread(false);
    setItems(body.data.items);
    setCanManage(body.data.canManage);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const mark = (it: HandoffItem) => action.run(`mark:${it.id}`, async () => {
    setError(null);
    const r = await requestJson(`/api/admin/staff-ask/handoffs/${it.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handled: !it.handled }) });
    if (!r.ok) { setError(serverErrorText(r.body, '처리 표시를 저장하지 못했습니다.')); return; }
    setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, handled: !it.handled } : x)));
  });
  const remove = (it: HandoffItem) => action.run(`delete:${it.id}`, async () => {
    setError(null);
    const r = await requestJson(`/api/admin/staff-ask/handoffs/${it.id}`, { method: 'DELETE' });
    setConfirmDelete(null);
    if (!r.ok) { setError(serverErrorText(r.body, '지우지 못했습니다.')); return; }
    setItems((cur) => cur.filter((x) => x.id !== it.id));
  });

  const open = items.filter((x) => !x.handled).length;
  const disabled = !canManage || action.running !== null;
  return (
    <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">직원이 남긴 질문{!unread && !loading && items.length > 0 ? ` · 처리 안 한 것 ${open}건` : ''}</h2>
        <button type="button" onClick={() => void load()} className="text-xs text-slate-500 underline">다시 불러오기</button>
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        답이 문서를 인용하지 못했을 때 직원이 &lsquo;담당자에게 질문 남기기&rsquo;로 남긴 글입니다. 어떤 규정을 더 올려야 하는지 볼 수 있습니다.
        이름·연락처는 직원이 적었을 때만 있고, 답은 직원 창으로 돌아가지 않으니 연락처로 직접 알려 주세요. 최근 {HANDOFF_LIST_MAX}건까지 보이고 30일 뒤 지워집니다.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      {loading ? <p role="status" className="mt-4 text-sm text-slate-500">불러오는 중…</p>
        : items.length === 0 ? <p role={unread ? 'alert' : undefined} className={`mt-4 text-sm ${unread ? 'text-red-600' : 'text-slate-500'}`}>{emptyListText(unread, '아직 남긴 질문이 없습니다.', '직원이 남긴 질문을')}</p>
        : (
          <ul className="mt-4 divide-y divide-slate-100">
            {items.map((it) => (
              <li key={it.id} className={`py-3 ${it.handled ? 'opacity-60' : ''}`}>
                <p className="whitespace-pre-line break-words text-sm text-slate-900">{it.question}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span className="whitespace-nowrap">{when(it.createdAt)}</span>
                  {it.agentName && <span>{it.agentName}</span>}
                  {(it.name || it.contact) && <span className="break-all text-slate-700">{[it.name, it.contact].filter(Boolean).join(' · ')}</span>}
                  {it.handled && <span className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-px text-[11px] font-medium text-slate-600">처리함</span>}
                  <span className="ml-auto flex gap-3 whitespace-nowrap">
                    <button type="button" onClick={() => void mark(it)} disabled={disabled} className="font-medium text-ws-accent hover:underline disabled:opacity-40">{it.handled ? '처리 안 함으로' : '처리함'}</button>
                    {confirmDelete === it.id ? (
                      <>
                        <button type="button" onClick={() => void remove(it)} disabled={disabled} className="font-semibold text-red-600 hover:underline disabled:opacity-40">정말 지우기</button>
                        <button type="button" onClick={() => setConfirmDelete(null)} className="text-slate-500 hover:underline">그만두기</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmDelete(it.id)} disabled={disabled} className="text-slate-500 hover:text-red-600 disabled:opacity-40">지우기</button>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
