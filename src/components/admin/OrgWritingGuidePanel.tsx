'use client';

import { useEffect, useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { WRITING_GUIDE_MAX } from '@/lib/writer-context-spec';

type Loaded = { orgName: string | null; guide: string; canEdit: boolean };

const EXAMPLE = `예)
- 기관 이름은 '본 협회' 대신 '한국식품산업협회'로 씁니다.
- 외부 메일은 '안녕하십니까'로 시작하고, 끝에 아래 서명을 붙입니다.
  한국식품산업협회 {부서} {이름} {직위} / {연락처}
- 상대 기관은 '귀 기관', 상대 대표는 '대표님'으로 부릅니다.`;

/**
 * 기관 공통 작성 지침(2026-12-11, 0142) — 기관 전체 관리자가 적으면 이 기관의 모든 비서·입력형 앱의 글(메일·공문·보고서)에 붙는다.
 * 기관 이름·직원의 부서·이름·직위·연락처는 따로 적지 않아도 AI가 받는다(직원 '내 정보')
 */
export default function OrgWritingGuidePanel() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [unread, setUnread] = useState(false);
  const [guide, setGuide] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const saving = useInFlight();

  useEffect(() => {
    void requestJson('/api/admin/writing-guide').then((r) => {
      if (!r.ok) { if (r.status !== 401 && r.status !== 403) setUnread(true); return; }
      const d = (r.body as { data: Loaded }).data;
      setLoaded(d);
      setGuide(d.guide);
    });
  }, []);

  if (unread) {
    return (
      <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">기관 공통 작성 지침</h2>
        <p role="alert" className="mt-2 text-sm text-amber-700">지금 지침을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.</p>
      </section>
    );
  }
  if (!loaded) return null;

  const save = () => saving.run('save', async () => {
    setMsg(null);
    const r = await requestJson('/api/admin/writing-guide', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guide }) });
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '지침을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.') }); return; }
    setGuide((r.body as { data: { guide: string } }).data.guide);
    setMsg({ ok: true, text: '저장했습니다. 다음 질문·앱 실행부터 모든 비서·앱에 적용됩니다.' });
  });

  return (
    <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">기관 공통 작성 지침</h2>
      <p className="mt-1 text-sm text-slate-500">
        여기 적은 지침은 이 기관의 모든 비서·입력형 앱이 메일·공문·보고서를 쓸 때 따릅니다(기관 이름 표기, 메일 서명 꼴, 호칭, 쓰지 말 표현 등).
        기관 이름({loaded.orgName ?? '—'})과 직원의 부서·이름·직위·연락처는 따로 적지 않아도 AI가 받습니다 — 직위·연락처는 직원이 '내 정보'에서 적습니다.
      </p>
      <textarea value={guide} disabled={!loaded.canEdit || saving.running !== null} onChange={(e) => setGuide(e.target.value)}
        rows={8} maxLength={WRITING_GUIDE_MAX} placeholder={EXAMPLE}
        className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-6 disabled:bg-slate-50" />
      <div className="mt-1 text-right text-xs text-slate-400">{guide.length.toLocaleString('ko-KR')} / {WRITING_GUIDE_MAX.toLocaleString('ko-KR')}자</div>
      {loaded.canEdit ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={saving.running !== null} className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-50">
            {saving.running ? '저장 중…' : '저장'}
          </button>
          {msg && <span role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</span>}
        </div>
      ) : (
        <p className="mt-3 text-xs text-slate-500">기관 전체 관리자(최상위 부서 소속)만 바꿀 수 있습니다.</p>
      )}
    </section>
  );
}
