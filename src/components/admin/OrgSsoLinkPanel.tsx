'use client';

import { useEffect, useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';

type Mapping = { value: string; departmentId: string };
type Loaded = {
  link: { enabled: boolean; hasKey: boolean; keyCreatedAt: string | null; emailDomains: string[]; deptMappings: Mapping[] };
  provisionDepartmentId: string | null;
  linkUrl: string | null;
  departments: { id: string; name: string }[];
  canManage: boolean;
};

const MAX_MAPPINGS = 100;

/**
 * 그룹웨어 링크 로그인 · 처음 온 직원 자동 등록(2026-12-11, 0141).
 * 기관 전체 관리자가 대기 부서를 고르면 처음 온 직원을 동의를 받은 뒤 자동으로 등록하고(링크·기관 계정 둘 다),
 * 링크 키를 만들어 그룹웨어 쪽에 주면 직원이 그룹웨어 링크 하나로 들어온다(일반 직원만, 12시간). 규격: docs/GROUPWARE_LINK_LOGIN.md
 */
export default function OrgSsoLinkPanel() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [unread, setUnread] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [domains, setDomains] = useState('');
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [waiting, setWaiting] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [keyConfirm, setKeyConfirm] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = useInFlight();

  const fill = (data: Loaded) => {
    setLoaded(data);
    setEnabled(data.link.enabled);
    setDomains(data.link.emailDomains.join(', '));
    setMappings(data.link.deptMappings);
    setWaiting(data.provisionDepartmentId ?? '');
  };

  useEffect(() => {
    void requestJson('/api/admin/sso/link').then((r) => {
      if (!r.ok) { if (r.status !== 401 && r.status !== 403) setUnread(true); return; }
      fill((r.body as { data: Loaded }).data);
    });
  }, []);

  if (unread) {
    return (
      <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">그룹웨어 링크 로그인 · 자동 등록</h2>
        <p role="alert" className="mt-2 text-sm text-amber-700">지금 설정을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.</p>
      </section>
    );
  }
  if (!loaded) return null;

  const save = () => busy.run('save', async () => {
    setMsg(null);
    const r = await requestJson('/api/admin/sso/link', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled,
        emailDomains: domains.split(/[\s,]+/).filter(Boolean),
        deptMappings: mappings.filter((m) => m.value.trim() || m.departmentId),
        provisionDepartmentId: waiting || null,
      }),
    });
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '설정을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.') }); return; }
    fill((r.body as { data: Loaded }).data);
    setMsg({ ok: true, text: '저장했습니다.' });
  });

  const makeKey = () => busy.run('key', async () => {
    // 두 번 눌러 확인(확인 창이 막힌 브라우저가 있다) — 이미 키가 있으면 옛 키가 곧바로 무효가 된다
    if (loaded.link.hasKey && !keyConfirm) { setKeyConfirm(true); return; }
    setKeyConfirm(false);
    setMsg(null);
    const r = await requestJson('/api/admin/sso/link/key', { method: 'POST' });
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '링크 키를 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.') }); return; }
    const data = (r.body as { data: { key: string; keyCreatedAt: string } }).data;
    setNewKey(data.key);
    setLoaded({ ...loaded, link: { ...loaded.link, hasKey: true, keyCreatedAt: data.keyCreatedAt } });
  });

  const disabled = !loaded.canManage || busy.running !== null;
  const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50';
  return (
    <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">그룹웨어 링크 로그인 · 처음 온 직원 자동 등록</h2>
      <p className="mt-1 text-sm text-slate-500">
        직원이 그룹웨어에 걸린 링크 하나로 비밀번호 없이 들어옵니다(일반 직원만 — 관리자는 비밀번호로). 처음 온 직원은 개인정보 제공 동의를 받은 뒤
        계정을 자동으로 만듭니다. 기관 계정 로그인(SSO)으로 처음 온 직원에게도 같은 자동 등록이 적용됩니다.
      </p>

      <h3 className="mt-5 text-sm font-semibold text-slate-800">처음 온 직원 자동 등록</h3>
      <label className="mt-2 block text-sm text-slate-700">
        대기 부서(비우면 자동 등록 끔)
        <select value={waiting} disabled={disabled} onChange={(e) => setWaiting(e.target.value)} className={field}>
          <option value="">— 자동 등록 끔 —</option>
          {loaded.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <p className="mt-1 text-xs text-slate-500">
        그룹웨어 부서가 아래 짝 표에 없으면 이 부서에 넣고, 관리자가 나중에 옮깁니다. 대기 부서에는 부서 전용 비서·문서를 두지 마세요(기관 전체 공개 자료만 보이게).
        자동 등록은 허용 이메일 도메인 안의 이메일만 받습니다 — 링크는 아래 칸, 기관 계정 로그인은 위 SSO 설정의 도메인.
      </p>

      <h3 className="mt-6 text-sm font-semibold text-slate-800">그룹웨어 링크</h3>
      <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
        <div>링크 키: {loaded.link.hasKey ? `있음(${loaded.link.keyCreatedAt ? new Date(loaded.link.keyCreatedAt).toLocaleString('ko-KR') : '만든 때 모름'})` : '아직 없음'}</div>
        {loaded.linkUrl && <div className="mt-1 break-all">링크 주소: <code className="text-xs">{loaded.linkUrl}{'{토큰}'}</code></div>}
        {loaded.canManage && (
          <button type="button" disabled={disabled} onClick={makeKey} className="mt-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-white disabled:opacity-40">
            {busy.running === 'key' ? '만드는 중…' : keyConfirm ? '한 번 더 누르면 새 키 — 옛 키는 곧바로 무효' : loaded.link.hasKey ? '새 키 만들기' : '링크 키 만들기'}
          </button>
        )}
        {newKey && (
          <div role="status" className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
            새 키(이 화면을 닫으면 다시 볼 수 없습니다 — 기관 전산 담당자에게 메일 본문이 아닌 안전한 길로 전해 주세요):
            <code className="mt-1 block select-all break-all font-mono text-sm">{newKey}</code>
          </div>
        )}
      </div>

      <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={enabled} disabled={disabled} onChange={(e) => setEnabled(e.target.checked)} />
        그룹웨어 링크 로그인 켜기
      </label>
      <label className="mt-3 block text-sm text-slate-700">
        허용 이메일 도메인(쉼표로, 10개까지 — 예: kfia.or.kr)
        <input value={domains} disabled={disabled} onChange={(e) => setDomains(e.target.value)} className={field} />
      </label>

      <div className="mt-3 text-sm text-slate-700">그룹웨어 부서 → WORKON 부서(로그인할 때마다 일반 직원의 부서를 맞춥니다)</div>
      <div className="mt-1 space-y-2">
        {mappings.map((m, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input value={m.value} disabled={disabled} placeholder="그룹웨어 부서 이름"
              onChange={(e) => setMappings(mappings.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
              className="min-w-[10rem] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            <span className="text-slate-400">→</span>
            <select value={m.departmentId} disabled={disabled}
              onChange={(e) => setMappings(mappings.map((x, j) => (j === i ? { ...x, departmentId: e.target.value } : x)))}
              className="min-w-[10rem] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
              <option value="">부서 고르기</option>
              {loaded.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button type="button" disabled={disabled} onClick={() => setMappings(mappings.filter((_, j) => j !== i))} className="whitespace-nowrap text-xs text-slate-500 hover:text-red-600 disabled:opacity-40">빼기</button>
          </div>
        ))}
        {loaded.canManage && mappings.length < MAX_MAPPINGS && (
          <button type="button" disabled={disabled} onClick={() => setMappings([...mappings, { value: '', departmentId: '' }])}
            className="text-xs text-ws-accent-text hover:underline disabled:opacity-40">+ 짝 더하기</button>
        )}
      </div>

      {loaded.canManage ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" disabled={disabled} onClick={save} className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-50">
            {busy.running === 'save' ? '저장 중…' : '저장'}
          </button>
          {msg && <span role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</span>}
        </div>
      ) : (
        <p className="mt-4 text-xs text-slate-500">기관 전체 관리자(최상위 부서 소속)만 바꿀 수 있습니다.</p>
      )}
    </section>
  );
}
