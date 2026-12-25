'use client';

import { useEffect, useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { cleanOtpCode } from '@/lib/otp-spec';

type Setup = { secret: string; qr: string };
const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });
const INPUT = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300';
const BUTTON = 'rounded-xl bg-[#1C2B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#243660] disabled:opacity-50';

/**
 * 내 2단계 인증(2026-12-25, 0148) — 휴대폰 인증 앱(구글 OTP·Microsoft Authenticator 등)의 6자리 숫자.
 * 켜면 다음 로그인부터 비밀번호 뒤에 숫자를 묻는다. 끄려면 지금 비밀번호와 숫자를 둘 다 입력한다
 */
export default function MyOtp() {
  // 못 읽은 것과 꺼진 것을 가른다 — 못 읽었으면 켜고 끄게 두지 않는다
  const [state, setState] = useState<'loading' | 'unread' | 'hidden' | 'off' | 'on'>('loading');
  const [enabledAt, setEnabledAt] = useState<string | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const flight = useInFlight();
  const busy = flight.running !== null;

  useEffect(() => {
    let active = true;
    requestJson('/api/my/otp').then((r) => {
      if (!active) return;
      if (!r.ok) { setState(r.status === 401 || r.status === 403 ? 'hidden' : 'unread'); return; }
      const d = (r.body as { data?: { enabled?: boolean; enabledAt?: string | null } } | null)?.data;
      setEnabledAt(d?.enabledAt ?? null);
      setState(d?.enabled ? 'on' : 'off');
    });
    return () => { active = false; };
  }, []);

  if (state === 'loading' || state === 'hidden') return null;

  const start = () => flight.run('start', async () => {
    setMsg(null);
    const r = await requestJson('/api/my/otp/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
    const data = (r.body as { data?: Setup } | null)?.data;
    if (!r.ok || !data?.secret || !data.qr) { setMsg({ ok: false, text: serverErrorText(r.body, '등록을 시작하지 못했습니다.') }); return; }
    setSetup(data);
    setCode(''); setPassword('');
  });

  const enable = () => flight.run('enable', async () => {
    setMsg(null);
    const r = await requestJson('/api/my/otp/enable', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '켜지 못했습니다.') }); return; }
    setEnabledAt((r.body as { data?: { enabledAt?: string } } | null)?.data?.enabledAt ?? null);
    setSetup(null); setCode(''); setState('on');
    setMsg({ ok: true, text: '2단계 인증을 켰습니다. 다음 로그인부터 인증 숫자를 묻습니다.' });
  });

  const disable = () => flight.run('disable', async () => {
    setMsg(null);
    const r = await requestJson('/api/my/otp', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, code }) });
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '끄지 못했습니다.') }); return; }
    setTurningOff(false); setCode(''); setPassword(''); setEnabledAt(null); setState('off');
    setMsg({ ok: true, text: '2단계 인증을 껐습니다.' });
  });

  const codeField = (
    <input
      value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={8}
      placeholder="6자리 숫자" aria-label="인증 숫자" className={INPUT}
    />
  );

  return (
    <section aria-label="2단계 인증" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-slate-900">2단계 인증</h2>
      {state === 'unread' && <p role="alert" className="mt-2 text-sm text-amber-700">지금 2단계 인증 설정을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.</p>}

      {state === 'off' && !setup && (
        <>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            켜면 로그인할 때 비밀번호 뒤에 휴대폰 인증 앱(구글 OTP, Microsoft Authenticator 등)의 6자리 숫자를 한 번 더 입력합니다.
            휴대폰을 잃거나 바꾸면 기관 관리자가 풀어 줍니다.
          </p>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="지금 비밀번호(본인 확인)" aria-label="지금 비밀번호" className={`mt-3 ${INPUT}`} />
          <button type="button" onClick={start} disabled={busy || !password} className={`mt-2 ${BUTTON}`}>{busy ? '준비하는 중…' : '2단계 인증 켜기'}</button>
        </>
      )}

      {state === 'off' && setup && (
        <div className="mt-2 space-y-3">
          <p className="text-xs leading-relaxed text-slate-600">① 인증 앱에서 아래 QR을 찍습니다(찍을 수 없으면 키를 직접 입력). ② 앱에 보이는 6자리 숫자를 입력하고 &lsquo;켜기&rsquo;를 누릅니다.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt="인증 앱 등록용 QR" width={176} height={176} className="rounded-lg border border-slate-200 bg-white p-2" />
          <p className="break-all text-xs text-slate-500">키: <span className="select-all font-mono text-slate-800">{setup.secret}</span></p>
          {codeField}
          <div className="flex gap-2">
            <button type="button" onClick={enable} disabled={busy || !cleanOtpCode(code)} className={BUTTON}>{busy ? '확인하는 중…' : '켜기'}</button>
            <button type="button" onClick={() => { setSetup(null); setCode(''); setMsg(null); }} disabled={busy} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm">취소</button>
          </div>
          <p className="text-xs text-slate-400">이 화면을 벗어나면 키는 다시 볼 수 없습니다. &lsquo;켜기&rsquo;를 누르기 전에는 로그인에 아무 영향이 없습니다.</p>
        </div>
      )}

      {state === 'on' && (
        <>
          <p className="mt-1 text-xs text-slate-500">쓰는 중{enabledAt ? ` · ${day(enabledAt)}에 켬` : ''}. 로그인할 때 인증 앱의 숫자를 묻습니다.</p>
          {!turningOff ? (
            <button type="button" onClick={() => { setTurningOff(true); setMsg(null); }} className="mt-3 rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-700">2단계 인증 끄기</button>
          ) : (
            <div className="mt-3 space-y-2">
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="지금 비밀번호" aria-label="지금 비밀번호" className={INPUT} />
              {codeField}
              <div className="flex gap-2">
                <button type="button" onClick={disable} disabled={busy || !password || !cleanOtpCode(code)} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? '끄는 중…' : '끄기'}</button>
                <button type="button" onClick={() => { setTurningOff(false); setCode(''); setPassword(''); setMsg(null); }} disabled={busy} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm">취소</button>
              </div>
            </div>
          )}
        </>
      )}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</p>}
    </section>
  );
}
