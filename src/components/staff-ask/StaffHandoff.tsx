'use client';

import { useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { STAFF_KEY_HEADER } from '@/lib/staff-ask/spec';
import {
  HANDOFF_BUTTON_LABEL, HANDOFF_CONTACT_MAX, HANDOFF_DONE_NOTE, HANDOFF_INTRO, HANDOFF_MESSAGES, HANDOFF_NAME_MAX, HANDOFF_QUESTION_MAX,
} from '@/lib/staff-ask/handoff-spec';

/**
 * 근거를 못 찾은 질문을 담당자에게 남기기(2026-12-24, 0145) — 답이 문서를 인용하지 못한 마지막 답 아래.
 * 단추를 눌러 칸을 열고 '남기기'를 눌러야 저장된다(누르지 않으면 서버에 아무것도 남지 않는다). 답은 이 화면으로 돌아오지 않는다
 */
export function StaffHandoff({ staffKey, logId, question }: { staffKey: string; logId: string; question: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(question.slice(0, HANDOFF_QUESTION_MAX));
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const flight = useInFlight();

  const send = () => flight.run('handoff', async () => {
    setError(null);
    const r = await requestJson('/api/staff/handoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [STAFF_KEY_HEADER]: staffKey },
      body: JSON.stringify({ logId, question: text, name, contact }),
    });
    // 이미 남긴 질문(409)도 남긴 것으로 보인다 — 다시 누를 것이 없다
    if (r.ok || r.status === 409) { setSent(true); return; }
    setError(serverErrorText(r.body, HANDOFF_MESSAGES.failed));
  });

  if (sent) return <p role="status" className="mt-3 text-[12px] text-ws-accent-text">{HANDOFF_DONE_NOTE}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 rounded-lg border border-ws-accent/30 px-3 py-1.5 text-[12px] font-semibold text-ws-accent hover:bg-ws-accent/5">
        {HANDOFF_BUTTON_LABEL}
      </button>
    );
  }
  const input = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-[13px] text-slate-800 focus:border-ws-accent focus:outline-none';
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-[12px] leading-5 text-slate-600">{HANDOFF_INTRO}</p>
      <textarea aria-label="남길 질문" value={text} onChange={(e) => setText(e.target.value)} maxLength={HANDOFF_QUESTION_MAX} rows={3} className={input} />
      <div className="grid gap-2 sm:grid-cols-2">
        <input aria-label="이름(선택)" placeholder="이름(선택)" value={name} onChange={(e) => setName(e.target.value)} maxLength={HANDOFF_NAME_MAX} className={input} />
        <input aria-label="연락처(선택)" placeholder="연락처(선택) — 내선·메신저·메일" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={HANDOFF_CONTACT_MAX} className={input} />
      </div>
      {error && <p role="alert" className="text-[12px] text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void send()} disabled={flight.running !== null || !text.trim()} className="rounded-lg bg-ws-accent px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40">
          {flight.running ? '남기는 중…' : '남기기'}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={flight.running !== null} className="text-[12px] text-slate-500 underline">그만두기</button>
      </div>
    </div>
  );
}
