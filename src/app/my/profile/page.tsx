'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { JOB_TITLE_MAX, PHONE_MAX } from '@/lib/writer-context-spec';

type Profile = { orgName: string | null; departmentName: string | null; name: string | null; email: string | null; jobTitle: string | null; phone: string | null; hasOrgGuide: boolean };

/**
 * 내 정보(2026-12-11, 0142) — AI가 메일·공문 초안의 기관 이름·보내는 사람·연락처·서명에 쓰는 값.
 * 기관·부서·이름·이메일은 관리자가 정하고(보기만), 직위·연락처는 직원이 적는다.
 */
export default function MyProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unread, setUnread] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const saving = useInFlight();

  useEffect(() => {
    void requestJson('/api/my/profile').then((r) => {
      if (!r.ok) { setUnread(true); return; }
      const p = (r.body as { data: Profile }).data;
      setProfile(p);
      setJobTitle(p.jobTitle ?? '');
      setPhone(p.phone ?? '');
    });
  }, []);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void saving.run('save', async () => {
      setMsg(null);
      const r = await requestJson('/api/my/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobTitle, phone }) });
      if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '내 정보를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.') }); return; }
      const d = (r.body as { data: { jobTitle: string | null; phone: string | null } }).data;
      setJobTitle(d.jobTitle ?? '');
      setPhone(d.phone ?? '');
      setMsg({ ok: true, text: '저장했습니다. 다음 질문·앱 실행부터 AI가 이 정보를 씁니다.' });
    });
  };

  const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none';
  const row = (label: string, value: string | null) => (
    <div className="flex gap-3 text-sm"><span className="w-16 shrink-0 text-slate-500">{label}</span><span className="break-all text-slate-900">{value || '—'}</span></div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] pt-14">
      <div className="mx-auto max-w-md px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">내 정보</h1>
            <p className="mt-0.5 text-sm text-slate-500">AI가 메일·공문 초안의 보내는 사람·서명에 이 정보를 씁니다.</p>
          </div>
          <Link href="/" className="text-sm font-medium text-slate-600 hover:text-slate-900">← 홈</Link>
        </div>

        {unread && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">내 정보를 지금 불러오지 못했습니다. 화면을 새로 고쳐 주세요.</p>}

        {profile && (
          <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="space-y-1.5 rounded-xl bg-slate-50 p-3">
              {row('기관', profile.orgName)}
              {row('부서', profile.departmentName)}
              {row('이름', profile.name)}
              {row('이메일', profile.email)}
              <p className="pt-1 text-xs text-slate-400">기관·부서·이름·이메일은 기관 관리자가 정합니다.</p>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">직위(예: 대리, 주무관)</span>
              <input value={jobTitle} maxLength={JOB_TITLE_MAX} onChange={(e) => setJobTitle(e.target.value)} className={input} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">연락처(예: 02-1234-5678, 내선 123)</span>
              <input value={phone} maxLength={PHONE_MAX} onChange={(e) => setPhone(e.target.value)} className={input} />
            </label>
            <p className="text-xs leading-5 text-slate-500">
              적은 정보는 질문·앱 실행 때 AI 서비스에 함께 보냅니다(메일·공문의 보내는 사람·서명을 채우려고). 비워 두면 보내지 않습니다.
              {profile.hasOrgGuide ? ' 기관이 정한 공통 작성 지침도 함께 적용됩니다.' : ''}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={saving.running !== null} className="rounded-xl bg-ws-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-50">
                {saving.running ? '저장 중…' : '저장'}
              </button>
              {msg && <span role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</span>}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
