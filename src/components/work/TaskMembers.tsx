'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/work/client';
import { useInFlight } from '@/lib/use-in-flight';

/**
 * 함께 작업하는 사람(2026-12-05) — 작업을 만든 사람이 같은 기관 직원을 이메일로 더한다.
 * 보기만: 읽기·내려받기 / 함께 고치기: + 고치기·만들기 / 검토: + 확인 사항 처리·검토 완료. 서버가 권한을 다시 본다.
 */
type Role = 'owner' | 'viewer' | 'editor' | 'reviewer';
type Member = { userId: string; name: string | null; email: string | null; role: Role };
type MembersDto = { members: Member[]; canManage: boolean };

export const MEMBER_ROLE_LABEL: Record<Role, string> = {
  owner: '만든 사람',
  viewer: '보기만',
  editor: '함께 고치기',
  reviewer: '검토(검토 완료까지)',
};

export default function TaskMembers({ taskId }: { taskId: string }) {
  const flight = useInFlight();
  const [data, setData] = useState<MembersDto | null>(null);
  const [unread, setUnread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<Role, 'owner'>>('reviewer');
  const [handTo, setHandTo] = useState('');
  const [confirmHand, setConfirmHand] = useState(false);

  const load = useCallback(async () => {
    const r = await api<MembersDto>(`/api/work/tasks/${taskId}/members`);
    if (!r.ok) return setUnread(true);
    setUnread(false);
    setData(r.data);
  }, [taskId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function send(init: { method: 'POST'; json: { email: string; role: string } } | { method: 'DELETE' }, query = '') {
    const r = await api<MembersDto>(`/api/work/tasks/${taskId}/members${query}`, init);
    if (!r.ok) return setError(r.error.message);
    setError(null);
    setData(r.data);
    return true;
  }
  const add = () =>
    void flight.run('add', async () => {
      if (await send({ method: 'POST', json: { email, role } })) setEmail('');
    });

  // 작업 넘기기 — 넘긴 뒤 나는 '보기만'이 되므로 화면을 다시 읽는다
  const handOver = () =>
    void flight.run('hand', async () => {
      if (!confirmHand) return setConfirmHand(true);
      const r = await api<{ transferred: boolean }>(`/api/work/tasks/${taskId}/owner`, { method: 'POST', json: { email: handTo } });
      setConfirmHand(false);
      if (!r.ok) return setError(r.error.message);
      window.location.reload();
    });

  if (unread && !data) return <p className="text-[14px] text-red-700">함께 작업하는 사람을 지금 불러오지 못했습니다. 새로 고쳐 다시 열어 주세요.</p>;
  if (!data) return <p className="text-[14px] text-slate-500">불러오는 중…</p>;

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-[#E5EAF1] rounded-lg border border-[#DCE3EC]">
        {data.members.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[14px]">
            <span className="min-w-0 flex-1 break-all">
              <span className="font-medium">{m.name ?? '(이름 없음)'}</span>
              {m.email && <span className="ml-2 text-slate-500">{m.email}</span>}
            </span>
            {data.canManage && m.role !== 'owner' ? (
              <>
                <select
                  aria-label={`${m.name ?? m.email ?? ''} 역할`}
                  value={m.role}
                  disabled={flight.running !== null || !m.email}
                  onChange={(e) => {
                    const next = e.target.value;
                    void flight.run('role', () => send({ method: 'POST', json: { email: m.email ?? '', role: next } }));
                  }}
                  className="rounded-md border border-[#DCE3EC] px-2 py-1 text-[13px]"
                >
                  <option value="viewer">{MEMBER_ROLE_LABEL.viewer}</option>
                  <option value="editor">{MEMBER_ROLE_LABEL.editor}</option>
                  <option value="reviewer">{MEMBER_ROLE_LABEL.reviewer}</option>
                </select>
                <button
                  onClick={() => void flight.run('remove', () => send({ method: 'DELETE' }, `?user=${encodeURIComponent(m.userId)}`))}
                  disabled={flight.running !== null}
                  className="whitespace-nowrap text-[13px] text-red-700 hover:underline disabled:text-slate-400"
                >
                  빼기
                </button>
              </>
            ) : (
              <span className="whitespace-nowrap text-[13px] text-slate-600">{MEMBER_ROLE_LABEL[m.role]}</span>
            )}
          </li>
        ))}
      </ul>
      {data.members.length === 1 && <p className="text-[13px] text-slate-500">아직 함께 작업하는 사람이 없습니다.</p>}
      {data.canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="같은 기관 직원의 이메일"
            aria-label="함께 작업할 직원 이메일"
            className="min-w-0 flex-1 rounded-md border border-[#DCE3EC] px-3 py-2 text-[14px]"
          />
          <select value={role} onChange={(e) => setRole(e.target.value as Exclude<Role, 'owner'>)} aria-label="역할" className="rounded-md border border-[#DCE3EC] px-2 py-2 text-[14px]">
            <option value="viewer">{MEMBER_ROLE_LABEL.viewer}</option>
            <option value="editor">{MEMBER_ROLE_LABEL.editor}</option>
            <option value="reviewer">{MEMBER_ROLE_LABEL.reviewer}</option>
          </select>
          <button
            onClick={add}
            disabled={flight.running !== null || email.trim() === ''}
            className="whitespace-nowrap rounded-[10px] bg-ws-accent px-4 py-2 text-[14px] font-semibold text-white disabled:bg-slate-300"
          >
            더하기
          </button>
        </div>
      )}
      {data.canManage && (
        <div className="space-y-2 rounded-lg border border-[#DCE3EC] p-3">
          <p className="text-[13px] font-semibold text-slate-700">작업 넘기기</p>
          <p className="text-[12px] text-slate-500">인사이동·퇴직 때 이 작업의 주인을 같은 기관 동료에게 넘깁니다. 넘긴 뒤 나는 '보기만'으로 남고, 지우기·사람 정하기는 받은 사람이 합니다.</p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              value={handTo}
              onChange={(e) => {
                setHandTo(e.target.value);
                setConfirmHand(false);
              }}
              placeholder="받을 직원의 이메일"
              aria-label="작업을 받을 직원 이메일"
              className="min-w-0 flex-1 rounded-md border border-[#DCE3EC] px-3 py-2 text-[14px]"
            />
            <button
              onClick={handOver}
              disabled={flight.running !== null || handTo.trim() === ''}
              className="whitespace-nowrap rounded-[10px] border border-red-300 px-4 py-2 text-[14px] font-semibold text-red-700 disabled:border-slate-200 disabled:text-slate-400"
            >
              {confirmHand ? '한 번 더 누르면 넘깁니다' : '넘기기'}
            </button>
            {confirmHand && (
              <button onClick={() => setConfirmHand(false)} className="whitespace-nowrap text-[13px] text-slate-600 hover:underline">
                그만두기
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-[14px] text-red-700">{error}</p>}
      <p className="text-[12px] text-slate-500">보기만: 읽기·내려받기 · 함께 고치기: 고치기·파일 만들기 · 검토: 확인 사항 처리·검토 완료. 지우기와 사람 정하기는 만든 사람만 합니다.</p>
    </div>
  );
}
