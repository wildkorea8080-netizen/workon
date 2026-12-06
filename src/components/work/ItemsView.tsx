'use client';

import { useState } from 'react';
import { Card } from './WorkShell';
import type { ItemsDto } from './types';

type ItemPatch = { values?: Record<string, string>; type?: string; remove?: true };
type Item = ItemsDto['items'][number];

/** 고치기 칸의 처음 값 — 날짜 칸은 날짜, 없으면 원문 글(상대 기한·주기) */
export function itemEditDraft(it: Item, columns: ItemsDto['columns']): Record<string, string> {
  return Object.fromEntries(columns.map((c) => [c.key, it.values[c.key] || (c.type === 'date' ? it.values[`${c.key}Text`] ?? '' : '')]));
}

/** 바뀐 칸만 보낸다 — 아무것도 안 바뀌었으면 null */
export function itemEditPatch(it: Item, columns: ItemsDto['columns'], draft: Record<string, string>, type: string): ItemPatch | null {
  const before = itemEditDraft(it, columns);
  const values = Object.fromEntries(Object.entries(draft).filter(([k, v]) => v.trim() !== (before[k] ?? '').trim()));
  const patch: ItemPatch = {};
  if (Object.keys(values).length) patch.values = values;
  if (type !== it.type) patch.type = type;
  return patch.values || patch.type ? patch : null;
}

const FLAG_LABEL: Record<string, string> = {
  quote_not_found: '원문에서 확인 못함',
  date_unverified: '날짜 확인 필요',
  relative_deadline: '상대 기한',
  person_unverified: '담당·화자 확인 필요',
  secret_removed: '비밀값 지움',
  source_unknown: '출처 불명',
};

/**
 * 원자료에서 뽑은 항목(요청사항·결정·미결 과제…) — 원문 인용과 확인 표시를 그대로 보인다.
 * 날짜·담당은 원자료에 적힌 것만 남았다(빈 칸 = 확인 필요). 편집 권한이 있으면 줄마다 고치기·빼기(새 판 — editItems).
 */
export default function ItemsView({ data, canEdit = false, busy = false, onEdit }: { data: ItemsDto; canEdit?: boolean; busy?: boolean; onEdit?: (itemId: string, patch: ItemPatch) => Promise<boolean> }) {
  const cols = data.columns;
  const extra = data.extra ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [draftType, setDraftType] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editable = canEdit && Boolean(onEdit);
  const locked = busy || saving;
  const startEdit = (it: Item) => {
    setEditing(it.id);
    setDraft(itemEditDraft(it, cols));
    setDraftType(it.type);
    setConfirmRemove(null);
  };
  const send = async (itemId: string, patch: ItemPatch) => {
    if (!onEdit || saving) return;
    setSaving(true);
    try {
      if (await onEdit(itemId, patch)) {
        setEditing(null);
        setConfirmRemove(null);
      }
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card>
      <h2 className="text-[16px] font-semibold">{data.name}</h2>
      <p className="mt-1 text-[13px] text-slate-600">원자료에 적힌 값만 옮겼습니다. 빈 날짜·담당은 원자료에 없어서 비운 것입니다(짐작하지 않음). 줄마다 원문 인용을 펼쳐 대조하세요.{editable ? ' 직원이 아는 기한·담당은 \'고치기\'로 채우고, 잘못 뽑힌 줄은 \'빼기\'로 뺍니다(새 판으로 저장).' : ''}</p>
      {Object.values(data.meta).some(Boolean) && (
        <p className="mt-2 text-[13px] text-slate-700">{Object.entries(data.meta).filter(([, v]) => v).map(([k, v]) => `${k === 'place' ? '장소' : k === 'chair' ? '주관' : k === 'sender' ? '발신 기관' : k === 'docNumber' ? '문서번호' : k}: ${v}`).join(' · ')}</p>
      )}
      {data.items.length === 0 ? (
        <p className="mt-3 text-[14px] text-slate-500">뽑은 항목이 없습니다.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <caption className="sr-only">{data.name}</caption>
            <thead>
              <tr className="border-b border-[#DCE3EC] text-left text-slate-600">
                <th scope="col" className="px-2 py-1.5">번호</th>
                <th scope="col" className="px-2 py-1.5">{data.typeLabel}</th>
                {cols.map((c) => (
                  <th key={c.key} scope="col" className="px-2 py-1.5">{c.label}</th>
                ))}
                {extra.map((e) => (
                  <th key={e.label} scope="col" className="px-2 py-1.5">{e.label}</th>
                ))}
                <th scope="col" className="px-2 py-1.5">확인</th>
                {editable && <th scope="col" className="px-2 py-1.5"><span className="sr-only">고치기</span></th>}
              </tr>
            </thead>
            <tbody>
              {data.items.map((it) => editing === it.id ? (
                <tr key={it.id} className="border-b border-slate-100 bg-amber-50/40 align-top">
                  <td className="px-2 py-1.5 font-medium">{it.id}</td>
                  <td className="px-2 py-1.5">
                    {data.typeOptions?.length ? (
                      <select aria-label={`${it.id} ${data.typeLabel}`} value={draftType} onChange={(e) => setDraftType(e.target.value)} className="rounded border border-slate-300 px-1 py-1">
                        {data.typeOptions.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : it.type}
                  </td>
                  {cols.map((c) => (
                    <td key={c.key} className="px-2 py-1.5">
                      <input
                        aria-label={`${it.id} ${c.label}`}
                        value={draft[c.key] ?? ''}
                        maxLength={500}
                        placeholder={c.type === 'date' ? 'YYYY-MM-DD' : ''}
                        onChange={(e) => setDraft((d) => ({ ...d, [c.key]: e.target.value }))}
                        className="w-full min-w-[96px] rounded border border-slate-300 px-1.5 py-1"
                      />
                    </td>
                  ))}
                  {extra.map((e) => (
                    <td key={e.label} className="px-2 py-1.5 text-slate-600">{e.values[it.id] || '—'}</td>
                  ))}
                  <td className="px-2 py-1.5 text-[12px] text-slate-500">직원이 적은 값은 원자료와 대조하지 않습니다.</td>
                  <td className="whitespace-nowrap px-2 py-1.5">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        const patch = itemEditPatch(it, cols, draft, draftType);
                        if (!patch) setEditing(null);
                        else void send(it.id, patch);
                      }}
                      className="rounded bg-ws-accent px-2 py-1 text-[13px] font-semibold text-white disabled:opacity-50"
                    >
                      {saving ? '저장 중…' : '저장'}
                    </button>
                    <button type="button" disabled={saving} onClick={() => setEditing(null)} className="ml-1 rounded border border-slate-300 px-2 py-1 text-[13px]">취소</button>
                  </td>
                </tr>
              ) : (
                <tr key={it.id} className="border-b border-slate-100 align-top">
                  <td className="px-2 py-1.5 font-medium">{it.id}</td>
                  <td className="whitespace-nowrap px-2 py-1.5">{it.type}</td>
                  {cols.map((c) => {
                    const v = it.values[c.key];
                    const raw = c.type === 'date' && !v ? it.values[`${c.key}Text`] : undefined;
                    return (
                      <td key={c.key} className="px-2 py-1.5">
                        {v || (raw ? <span className="text-amber-800">{raw} (원문)</span> : <span className="text-slate-400">—</span>)}
                      </td>
                    );
                  })}
                  {extra.map((e) => (
                    <td key={e.label} className="px-2 py-1.5 text-slate-600">{e.values[it.id] || '—'}</td>
                  ))}
                  <td className="px-2 py-1.5">
                    {it.flags.length > 0 && <div className="text-amber-800">{it.flags.map((f) => FLAG_LABEL[f] ?? f).join(', ')}</div>}
                    <details>
                      <summary className="cursor-pointer text-[#003087]">원문</summary>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">{it.quote || '(인용 없음)'}</p>
                      <p className="text-[12px] text-slate-500">{it.sourceName ?? '출처 불명'}</p>
                      {it.notes.length > 0 && <p className="text-[12px] text-amber-800">{it.notes.join(' / ')}</p>}
                    </details>
                  </td>
                  {editable && (
                    <td className="whitespace-nowrap px-2 py-1.5">
                      <button type="button" disabled={locked || editing !== null} onClick={() => startEdit(it)} className="rounded border border-slate-300 px-2 py-1 text-[13px] disabled:opacity-50">고치기</button>
                      {confirmRemove === it.id ? (
                        <>
                          <button type="button" disabled={locked} onClick={() => void send(it.id, { remove: true })} className="ml-1 rounded bg-red-600 px-2 py-1 text-[13px] font-semibold text-white disabled:opacity-50">정말 빼기</button>
                          <button type="button" disabled={saving} onClick={() => setConfirmRemove(null)} className="ml-1 rounded border border-slate-300 px-2 py-1 text-[13px]">취소</button>
                        </>
                      ) : (
                        <button type="button" disabled={locked || editing !== null} onClick={() => setConfirmRemove(it.id)} className="ml-1 rounded border border-red-200 px-2 py-1 text-[13px] text-red-700 disabled:opacity-50">빼기</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
