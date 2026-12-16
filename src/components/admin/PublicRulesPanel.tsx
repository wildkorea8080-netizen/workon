'use client';

import { useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';
import {
  MAX_RULES_PER_IMPORT, PUBLIC_RULE_KINDS, RULE_STATE_LABELS, type PublicRuleKind, type RuleState,
} from '@/lib/public-rules/spec';

type ListedRule = { seq: string; ruleId: string; title: string; effective: string | null; state: RuleState };
type AgentOption = { id: string; name: string; tier: string };
type ImportResult = { seq: string; title: string; status: 'imported' | 'already' | 'failed' | 'skipped'; files: number; filesFailed: number; replaced: boolean; message?: string };

const STATE_CLASS: Record<RuleState, string> = {
  new: 'bg-slate-100 text-slate-600',
  imported: 'bg-emerald-50 text-emerald-700',
  revised: 'bg-amber-50 text-amber-700',
};
const DEFAULT_AGENT_NAME = '기관 규정 안내 비서';

/** 넣기 결과 요약 — 화면과 시험 공용 */
export function importSummary(results: ImportResult[]): string {
  const count = (s: ImportResult['status']) => results.filter((r) => r.status === s).length;
  const parts = [`넣음 ${count('imported')}건`];
  if (count('already')) parts.push(`이미 있음 ${count('already')}건`);
  if (count('failed')) parts.push(`실패 ${count('failed')}건`);
  if (count('skipped')) parts.push(`건너뜀 ${count('skipped')}건`);
  const missing = results.reduce((n, r) => n + r.filesFailed, 0);
  if (missing) parts.push(`못 받은 별표 ${missing}개`);
  return parts.join(' · ');
}

/**
 * 관리자 문서 화면의 '공개 규정 가져오기'(2026-12-16) — 공공기관·지방공사·공단이 국가법령정보(법제처)에 공개한
 * 자기 규정을 골라 비서 문서함에 넣는다. 기관 전체 관리자만(서버가 다시 본다). 운영 서버는 법제처에 등록되지 않은 주소라
 * 거절될 수 있다 — 그 까닭을 그대로 보인다.
 */
export default function PublicRulesPanel() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [kind, setKind] = useState<PublicRuleKind>('pi');
  const [orgName, setOrgName] = useState('');
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [agentId, setAgentId] = useState('');
  const [canManage, setCanManage] = useState(false);
  const [rules, setRules] = useState<ListedRule[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const action = useInFlight();

  async function openPanel() {
    setOpen((v) => !v);
    if (loaded) return;
    const reply = await requestJson(`/api/admin/public-rules?kind=${kind}`);
    if (reply.status === 403) { setHidden(true); return; }
    if (!reply.ok) { setError(serverErrorText(reply.body, '공개 규정 가져오기를 지금 열지 못했습니다.')); return; }
    const data = reply.body.data;
    setLoaded(true);
    setOrgName(data.orgName ?? '');
    setAgents(data.agents ?? []);
    setCanManage(Boolean(data.canManage));
    const preferred = (data.agents as AgentOption[]).find((a) => a.name === DEFAULT_AGENT_NAME) ?? data.agents?.[0];
    setAgentId(preferred?.id ?? '');
  }

  async function search() {
    setError(null);
    setResults(null);
    const reply = await requestJson(`/api/admin/public-rules?kind=${kind}&org=${encodeURIComponent(orgName.trim())}`);
    if (!reply.ok) {
      setRules(null);
      setError(serverErrorText(reply.body, reply.status === 0 ? '연결이 끊겨 찾지 못했습니다.' : '공개 규정을 지금 찾지 못했습니다.'));
      return;
    }
    const list: ListedRule[] = reply.body.data.rules ?? [];
    setRules(list);
    setTruncated(Boolean(reply.body.data.truncated));
    setPicked(new Set(list.filter((r) => r.state !== 'imported').map((r) => r.seq)));
  }

  async function importPicked() {
    const seqs = [...picked];
    if (!seqs.length || !agentId) return;
    setError(null);
    const all: ImportResult[] = [];
    for (let i = 0; i < seqs.length; i += MAX_RULES_PER_IMPORT) {
      const batch = seqs.slice(i, i + MAX_RULES_PER_IMPORT);
      setProgress(`${Math.min(i + batch.length, seqs.length)} / ${seqs.length}개 넣는 중…`);
      const reply = await requestJson('/api/admin/public-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, org: orgName.trim(), seqs: batch, agentId }),
      });
      if (!reply.ok) {
        setError(serverErrorText(reply.body, reply.status === 0 ? '연결이 끊겼습니다 — 넣은 것은 목록을 다시 찾아 확인해 주세요.' : '공개 규정을 지금 넣지 못했습니다.'));
        break;
      }
      all.push(...(reply.body.data.results as ImportResult[]));
    }
    setProgress(null);
    setResults(all);
    await search();
  }

  if (hidden) return null;
  const busy = action.running !== null;
  const pickable = (rules ?? []).filter((r) => r.state !== 'imported');

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <button type="button" onClick={() => void openPanel()} className="flex w-full items-center justify-between text-left">
        <span>
          <span className="text-base font-semibold text-slate-900">공개 규정 가져오기 (국가법령정보)</span>
          <span className="mt-1 block text-sm text-slate-500">공공기관·지방공사·공단이 국가법령정보센터에 공개한 우리 기관 규정을 골라 비서에 넣습니다. 별표(기준표) 파일도 함께 넣습니다.</span>
        </span>
        <span className="text-sm text-slate-400">{open ? '접기' : '열기'}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {loaded && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => { e.preventDefault(); void action.run('search', search); }}
            >
              <label className="text-sm">
                <span className="mb-1 block text-slate-600">종류</span>
                <select value={kind} onChange={(e) => { setKind(e.target.value as PublicRuleKind); setRules(null); }} className="rounded-lg border border-slate-200 px-3 py-2">
                  {(Object.keys(PUBLIC_RULE_KINDS) as PublicRuleKind[]).map((k) => <option key={k} value={k}>{PUBLIC_RULE_KINDS[k]}</option>)}
                </select>
              </label>
              <label className="min-w-[14rem] flex-1 text-sm">
                <span className="mb-1 block text-slate-600">기관 이름 (국가법령정보센터에 적힌 이름)</span>
                <input value={orgName} onChange={(e) => setOrgName(e.target.value)} maxLength={60} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
              </label>
              <button type="submit" disabled={busy || !orgName.trim()} className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40">
                {action.running === 'search' ? '찾는 중…' : '찾기'}
              </button>
            </form>
          )}

          {rules && rules.length === 0 && (
            <p className="text-sm text-slate-500">이 이름으로 공개된 현행 규정을 찾지 못했습니다. 국가법령정보센터에 적힌 기관 이름과 같은지 확인해 주세요(협회·재단 등 공개 대상이 아닌 기관은 없을 수 있습니다).</p>
          )}

          {rules && rules.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span>현행 규정 {rules.length}개 · 고른 것 {picked.size}개{truncated ? ' · 목록이 길어 앞 500건만 보았습니다' : ''}</span>
                <span className="flex gap-2">
                  <button type="button" onClick={() => setPicked(new Set(pickable.map((r) => r.seq)))} className="text-ws-accent-text hover:underline">새것·개정 모두 고르기</button>
                  <button type="button" onClick={() => setPicked(new Set())} className="text-slate-500 hover:underline">모두 풀기</button>
                </span>
              </div>
              <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100">
                {rules.map((r) => (
                  <li key={r.seq} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      aria-label={`${r.title} 고르기`}
                      disabled={r.state === 'imported'}
                      checked={picked.has(r.seq)}
                      onChange={(e) => setPicked((prev) => { const next = new Set(prev); if (e.target.checked) next.add(r.seq); else next.delete(r.seq); return next; })}
                    />
                    <span className="flex-1 break-all text-slate-800">{r.title}</span>
                    <span className="whitespace-nowrap text-xs text-slate-400">{r.effective ? `시행 ${r.effective}` : ''}</span>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${STATE_CLASS[r.state]}`}>{RULE_STATE_LABELS[r.state]}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-sm">
                  <span className="mb-1 block text-slate-600">넣을 비서</span>
                  <select value={agentId} onChange={(e) => setAgentId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
                    {agents.length === 0 && <option value="">(넣을 수 있는 비서가 없습니다)</option>}
                    {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={busy || !canManage || picked.size === 0 || !agentId}
                  onClick={() => void action.run('import', importPicked)}
                  className="rounded-lg bg-ws-accent px-4 py-2 text-sm font-semibold text-white hover:bg-ws-accent-hover disabled:opacity-40"
                >
                  {progress ?? `고른 ${picked.size}개 넣기`}
                </button>
                {!canManage && <span className="text-xs text-slate-500">대리 접근 중에는 넣을 수 없습니다.</span>}
              </div>
              <p className="text-xs text-slate-500">개정된 규정을 넣으면 새 판이 읽히는 순간 옛 판이 내려갑니다. 넣은 문서는 위 문서 목록에서 읽기 상태를 볼 수 있습니다.</p>
            </div>
          )}

          {results && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
              <p className="font-medium text-slate-800">{importSummary(results)}</p>
              <ul className="mt-2 space-y-1 text-slate-600">
                {results.filter((r) => r.status !== 'imported' || r.message).map((r) => (
                  <li key={r.seq}>{r.title || r.seq}: {r.status === 'already' ? '이미 같은 판이 있습니다' : r.message ?? ''}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
