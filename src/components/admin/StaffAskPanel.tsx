'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import { REGULATION_ONLY_NO_AGENT, STAFF_ASK_AGENTS_MAX, STAFF_ASK_DAILY_CAP, STAFF_ASK_DEFAULT_AGENT_NAME, staffAskDocsWarning, staffRecentNote, type StaffRecent } from '@/lib/staff-ask/spec';

type Loaded = {
  enabled: boolean; reason: string | null; dailyCap: number; dailyCapMax: number; agentIds: string[]; hasKey: boolean; todayCount: number; defaultMissing: boolean;
  choices: { id: string; name: string; description: string | null; docs: { ready: number; reading: number; failed: number } | null }[]; canManage: boolean;
  recent: StaffRecent | null;
  /** '규정 비서 전용' 기관 — 비서 자동·사유 없음·링크 만들면 켜짐(2026-12-16) */
  regulationOnly?: boolean;
};

/**
 * 관리자 '직원 바로 묻기'(2026-12-15, 0143) — 링크 만들기(한 번만 보임)·켜고 끄기(사유)·비서 고르기·하루 상한.
 * 기관 전체 관리자만(서버가 다시 본다). 비서 자체(지시문·규정 파일)는 '비서 관리'에서 고친다
 */
/** 비서에 올린 규정 파일 — 못 읽었으면 '확인 못 함'(0으로 보이지 않게) */
function docsLabel(docs: Loaded['choices'][number]['docs']): string {
  if (!docs) return '규정 파일 수 확인 못 함';
  const parts = [`규정 파일 읽힘 ${docs.ready}개`];
  if (docs.reading) parts.push(`읽는 중 ${docs.reading}개`);
  if (docs.failed) parts.push(`못 읽음 ${docs.failed}개`);
  return parts.join(' · ');
}

export default function StaffAskPanel() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [reason, setReason] = useState('');
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [dailyCap, setDailyCap] = useState<number>(STAFF_ASK_DAILY_CAP.default);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const action = useInFlight();

  const load = useCallback(async () => {
    const r = await requestJson('/api/admin/staff-ask');
    if (!r.ok) { setLoadError(serverErrorText(r.body, '직원 바로 묻기 설정을 지금 불러오지 못했습니다.')); return; }
    const data = (r.body as { data: Loaded }).data;
    setLoadError(null);
    setLoaded(data);
    setEnabled(data.enabled);
    setReason(data.reason ?? '');
    setAgentIds(data.agentIds);
    setDailyCap(data.dailyCap);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const issue = () => action.run('key', async () => {
    setMsg(null);
    setCopied(null);
    const r = await requestJson('/api/admin/staff-ask/key', { method: 'POST' });
    setConfirmKey(false);
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '링크를 만들지 못했습니다.') }); return; }
    const data = (r.body as { data: { link: string; enabled?: boolean } }).data;
    setLink(data.link);
    // 설정을 다시 읽지 않는다 — 저장하지 않은 체크·상한 고침이 사라지지 않게(링크 있음과, 규정 비서 전용 기관이면 켜짐만 바꿈)
    setLoaded((l) => (l ? { ...l, hasKey: true, ...(data.enabled ? { enabled: true } : {}) } : l));
    if (data.enabled) setEnabled(true);
  });

  const save = () => action.run('save', async () => {
    setMsg(null);
    const r = await requestJson('/api/admin/staff-ask', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, reason, agentIds, dailyCap }) });
    if (!r.ok) { setMsg({ ok: false, text: serverErrorText(r.body, '직원 바로 묻기 설정을 저장하지 못했습니다.') }); return; }
    const restored = ((r.body as { data?: { restoredAgents?: string[] } }).data?.restoredAgents ?? []).filter(Boolean);
    setMsg({
      ok: true,
      text: enabled
        ? `저장했습니다. 직원이 링크로 물을 수 있습니다.${restored.length ? ` 비서를 고르지 않아 '${restored.join("', '")}'(으)로 켰습니다.` : ''}`
        : '저장했습니다. 직원 창은 닫혀 있습니다.',
    });
    await load();
  });

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied('ok'); } catch { setCopied('failed'); }
  }

  if (loadError) return <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{loadError}</p>;
  if (!loaded) return <p role="status" className="text-sm text-slate-500">불러오는 중…</p>;
  const disabled = !loaded.canManage || action.running !== null;
  const auto = loaded.regulationOnly === true;
  const shown = auto ? loaded.choices.filter((c) => loaded.agentIds.includes(c.id)) : loaded.choices;
  const toggle = (id: string) => setAgentIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length >= STAFF_ASK_AGENTS_MAX ? list : [...list, id]));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">1. 직원용 링크</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          링크를 그룹웨어 메뉴에 붙여 두면 직원이 로그인 없이 들어옵니다. <b>링크는 만들 때 한 번만 보입니다</b> — 잃으면 새로 만드세요(옛 링크는 그 순간 끊깁니다).
          링크를 아는 사람은 누구나 물을 수 있으니 기관 밖에 알리지 마세요. 기관 정보의 접속 허용 IP를 정해 두면 그 사무실 네트워크에서만 열립니다.
          {auto && <> <b>링크를 만들면 직원 창이 바로 열립니다.</b></>}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-slate-600">{loaded.hasKey ? '링크가 있습니다.' : '아직 링크가 없습니다.'}</span>
          {loaded.hasKey && !confirmKey ? (
            <button type="button" onClick={() => setConfirmKey(true)} disabled={disabled} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40">링크 새로 만들기</button>
          ) : (
            <button type="button" onClick={() => void issue()} disabled={disabled} className="rounded-lg bg-ws-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40">
              {action.running === 'key' ? '만드는 중…' : loaded.hasKey ? '옛 링크를 끊고 새로 만들기' : '링크 만들기'}
            </button>
          )}
          {confirmKey && <button type="button" onClick={() => setConfirmKey(false)} className="text-xs text-slate-500 underline">그만두기</button>}
        </div>
        {link && (
          <div className="mt-3 rounded-xl border border-ws-accent/30 bg-ws-accent/5 p-3 text-sm">
            <p className="font-medium text-slate-800">새 링크 — 지금 복사해 그룹웨어 메뉴에 붙이세요. 이 화면을 떠나면 다시 볼 수 없습니다.{loaded.enabled && auto ? ' 직원 창이 열려 있습니다.' : ''}</p>
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs" />
            <div className="mt-2 flex items-center gap-3">
              <button type="button" onClick={() => void copy(link)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">복사</button>
              {copied === 'ok' && <span className="text-xs text-emerald-700">복사했습니다.</span>}
              {copied === 'failed' && <span className="text-xs text-amber-700">복사하지 못했습니다 — 위 칸을 눌러 전체를 골라 복사해 주세요.</span>}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">{auto ? '2. 직원 창에 나오는 비서' : '2. 직원이 쓸 비서'}</h2>
        {auto ? (
          <p className="mt-1 text-xs leading-5 text-slate-500">
            <Link href="/admin/agents" className="font-semibold underline">비서 관리</Link>에서 &lsquo;참고 문서 찾기&rsquo;를 켜고 &lsquo;노출 중&rsquo;인 비서가 자동으로 나옵니다({STAFF_ASK_AGENTS_MAX}개까지, 표시 순서대로).
            빼려면 비서 관리에서 &lsquo;노출 대기중&rsquo;으로 바꾸세요. 이 창에서는 비서에 올린 문서만으로 답합니다.
          </p>
        ) : (
        <p className="mt-1 text-xs leading-5 text-slate-500">
          기관 전체 공개·켜짐·문서 찾기가 켜진 공식 비서만 고를 수 있습니다({STAFF_ASK_AGENTS_MAX}개까지). 이 창에서는 비서에 올린 문서(와 기관 유형의 공통 기준 문서)만으로 답합니다 — 법령 조회·웹 검색은 쓰지 않습니다.
          비서를 늘리려면 '비서 관리'에서 만들거나 기본 비서·앱 세트에서 깐 뒤 여기서 체크하세요.
        </p>
        )}
        {loaded.defaultMissing && <p className="mt-2 text-xs text-amber-700">'{STAFF_ASK_DEFAULT_AGENT_NAME}'가 없습니다. '비서 관리'의 기본 비서·앱 세트에서 먼저 깔아 주세요.</p>}
        {shown.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">{auto ? REGULATION_ONLY_NO_AGENT : '고를 수 있는 비서가 없습니다.'}</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {shown.map((a) => (
              <li key={a.id}>
                <label className="flex items-start gap-2">
                  {!auto && <input type="checkbox" checked={agentIds.includes(a.id)} onChange={() => toggle(a.id)} disabled={!loaded.canManage} className="mt-0.5 accent-ws-accent" />}
                  <span>
                    <span className="font-medium text-slate-800">{a.name}</span>{a.description && <span className="block text-xs text-slate-500">{a.description}</span>}
                    <span className="block text-xs text-slate-500">{docsLabel(a.docs)}</span>
                    {agentIds.includes(a.id) && staffAskDocsWarning(a.docs) && (
                      <span className="block text-xs text-amber-700">{staffAskDocsWarning(a.docs)} <Link href="/admin/documents" className="font-semibold underline">문서 관리로</Link></span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">3. 켜기와 하루 상한</h2>
        <form className="mt-3 space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className="flex items-center gap-2 font-medium text-slate-800">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={!loaded.canManage} className="accent-ws-accent" />
            직원 창 열기
          </label>
          {enabled && !auto && (
            <label className="block text-slate-600">여는 사유(보안 기록에 남습니다)
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="예: 내부 규정 확인 시작" />
            </label>
          )}
          <label className="block text-slate-600">기관 전체 하루 질문 수
            <input type="number" min={STAFF_ASK_DAILY_CAP.min} max={loaded.dailyCapMax} value={dailyCap} onChange={(e) => setDailyCap(Number(e.target.value))} className="ml-2 w-28 rounded-lg border border-slate-200 px-2 py-1" />
            <span className="ml-2 text-xs text-slate-500">오늘 {loaded.todayCount.toLocaleString('ko-KR')}번 물었습니다.{loaded.dailyCapMax < STAFF_ASK_DAILY_CAP.max ? ` 이용 조건에 따라 ${loaded.dailyCapMax.toLocaleString('ko-KR')}까지 정할 수 있습니다.` : ''}{dailyCap > loaded.dailyCapMax ? ` 지금은 하루 ${loaded.dailyCapMax.toLocaleString('ko-KR')}번까지만 받습니다.` : ''}</span>
          </label>
          <p className="text-xs text-slate-500">직원 질문·답 글은 서버에 남기지 않습니다(대화는 직원 PC 브라우저에만). 사용량은 기관 예산에 잡힙니다.</p>
          {enabled && loaded.choices.some((c) => agentIds.includes(c.id) && staffAskDocsWarning(c.docs)) && (
            <p role="note" className="text-xs text-amber-700">고른 비서 중 아직 읽힌 규정 파일이 없는 비서가 있습니다 — 켜도 되지만 그 비서는 '문서에서 찾지 못했습니다'로만 답합니다(위 2번 안내).</p>
          )}
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-emerald-700' : 'text-red-600'}>{msg.text}</p>}
          <button type="submit" disabled={disabled} className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40">{action.running === 'save' ? '저장 중…' : '저장'}</button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">4. 최근 30일 직원 질문</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">질문 글은 남기지 않으므로 결과별 수만 보입니다. 근거 문서를 찾지 못한 질문이 많으면 직원이 찾는 규정이 아직 올라오지 않은 것입니다.</p>
        {loaded.recent ? (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              {recentItems(loaded.recent).map((it) => (
                <div key={it.label} className="rounded-xl bg-slate-50 px-3 py-2">
                  <dt className="text-xs text-slate-500">{it.label}</dt>
                  <dd className="text-lg font-semibold text-slate-900">{it.value.toLocaleString('ko-KR')}</dd>
                </div>
              ))}
            </dl>
            {staffRecentNote(loaded.recent) && <p role="note" className="mt-3 text-xs text-amber-700">{staffRecentNote(loaded.recent)} <Link href="/admin/documents" className="font-semibold underline">문서 관리로</Link></p>}
          </>
        ) : (
          <p className="mt-3 text-sm text-amber-700">지금 읽지 못했습니다 — 잠시 뒤 새로 고쳐 주세요.</p>
        )}
      </section>
    </div>
  );
}

/** 결과 칸 — 답한 질문(근거 찾음·못 찾음)·끝까지 보내지 못함(창을 닫음 등)·필터에 막힘·서비스 오류 */
function recentItems(r: StaffRecent): { label: string; value: number }[] {
  return [
    { label: '근거 문서를 찾은 답', value: r.answered },
    { label: '근거 문서를 못 찾은 답', value: r.noSource },
    { label: '끝까지 받지 못함', value: r.unfinished },
    { label: '금지어·개인정보로 막힘', value: r.rejected },
    { label: '서비스 오류', value: r.unavailable },
  ];
}
