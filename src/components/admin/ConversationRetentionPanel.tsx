'use client';

import { useEffect, useState } from 'react';
import { fetchOkJson, requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { RETENTION_CHOICES, RETENTION_GRACE_DAYS, retentionLabel } from '@/lib/conversation-retention-spec';

type View = { days: number | null; since: string | null; startsAt: string | null };
const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });

/** 대화 보관 기간(2026-12-25, 0147) — 기관 전체 관리자가 켜고 끈다. 기본은 꺼짐. 지운 대화는 되돌릴 수 없다 */
export default function ConversationRetentionPanel() {
  const [view, setView] = useState<View | null>(null);
  const [choice, setChoice] = useState('off');
  // 못 읽은 채로는 고르게 두지 않는다(지금 값을 모르고 저장하면 켜 둔 설정을 끌 수 있다). 권한이 없으면 칸을 보이지 않는다
  const [state, setState] = useState<'loading' | 'ready' | 'unread' | 'hidden'>('loading');
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const flight = useInFlight();

  useEffect(() => {
    let active = true;
    fetch('/api/admin/organization/conversation-retention')
      .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
      .then(({ status, body }) => {
        if (!active) return;
        if (body?.ok) { setView(body.data as View); setChoice(body.data.days ? String(body.data.days) : 'off'); setState('ready'); }
        else setState(status === 401 || status === 403 ? 'hidden' : 'unread');
      })
      .catch(() => { if (active) setState('unread'); });
    return () => { active = false; };
  }, []);

  if (state === 'loading' || state === 'hidden') return null;
  if (state === 'unread' || !view) {
    return (
      <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">대화 보관 기간</h2>
        <p role="alert" className="mt-2 text-sm text-amber-700">지금 설정을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.</p>
      </section>
    );
  }

  const next = choice === 'off' ? null : Number(choice);
  const changed = next !== view.days;
  // 켜거나 기간을 줄이는 것은 대화가 지워지는 쪽이라 한 번 더 묻는다
  const risky = next !== null && (view.days === null || next < view.days);

  const save = () => flight.run('save', async () => {
    setMsg(null);
    const res = await requestJson('/api/admin/organization/conversation-retention', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days: next }),
    });
    setConfirming(false);
    if (!res.ok) { setMsg({ ok: false, text: serverErrorText(res.body, '저장하지 못했습니다.') }); return; }
    const fresh = await fetchOkJson<{ data?: View }>('/api/admin/organization/conversation-retention');
    const data = fresh?.data ?? (res.body as { data?: View } | null)?.data ?? null;
    if (data) { setView(data); setChoice(data.days ? String(data.days) : 'off'); }
    setMsg({ ok: true, text: data ? '저장했습니다.' : '저장했습니다. 화면을 새로 고쳐 지금 설정을 확인해 주세요.' });
  });

  return (
    <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">대화 보관 기간</h2>
      <p className="mt-1 text-sm text-slate-500">
        켜면 마지막으로 쓴 지 정한 기간이 지난 대화를 자동으로 지웁니다 — 메시지, 그 대화에서 만든 파일, 붙인 첨부까지 지우고, 고정한 대화도 지웁니다.
        <strong className="font-semibold text-slate-700"> 지운 대화는 되돌릴 수 없습니다.</strong> 사용 기록(토큰·금액)과 감사 기록, 자료함에 담아 둔 파일, 업무 작업은 남습니다. 지운 대화의 답변 평가와 결과 보내기 기록은 함께 지워지고, 도입 현황·앱 실행 현황의 지난 달 &lsquo;새 대화&rsquo;·&lsquo;앱 실행&rsquo; 수는 지운 만큼 줄어듭니다.
        켜거나 기간을 줄인 뒤 {RETENTION_GRACE_DAYS}일 동안은 지우지 않고, 직원의 대화 목록에 안내가 보입니다. 기관 전체 관리자만 바꿀 수 있습니다.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <select aria-label="대화 보관 기간" value={choice} onChange={(e) => { setChoice(e.target.value); setConfirming(false); setMsg(null); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="off">끄기(지우지 않음)</option>
          {RETENTION_CHOICES.map((d) => <option key={d} value={String(d)}>{retentionLabel(d)}</option>)}
        </select>
        {!confirming && (
          <button type="button" onClick={() => (risky ? setConfirming(true) : save())} disabled={!changed || flight.running !== null} className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {flight.running ? '저장 중…' : '저장'}
          </button>
        )}
        <span className="text-xs text-slate-400">
          {view.days
            ? `지금: ${retentionLabel(view.days)}${view.startsAt ? (Date.parse(view.startsAt) > Date.now() ? ` · ${day(view.startsAt)}부터 지우기 시작` : ' · 지우는 중') : ''}`
            : '지금: 꺼짐'}
        </span>
      </div>
      {confirming && next !== null && (
        <div role="alertdialog" aria-label="대화 보관 기간 확인" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>마지막으로 쓴 지 {retentionLabel(next)}이 지난 대화가 {RETENTION_GRACE_DAYS}일 뒤부터 자동으로 지워집니다. 이 기관 모든 직원의 대화에 적용되고, 지운 대화는 되돌릴 수 없습니다.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={save} disabled={flight.running !== null} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">{flight.running ? '저장 중…' : '이대로 저장'}</button>
            <button type="button" onClick={() => setConfirming(false)} disabled={flight.running !== null} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">취소</button>
          </div>
        </div>
      )}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</p>}
    </section>
  );
}
