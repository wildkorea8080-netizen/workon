'use client';

import { useCallback, useEffect, useState } from 'react';
import { requestJson, serverErrorText } from '@/lib/ok-json';
import { useInFlight } from '@/lib/use-in-flight';

/**
 * 떠난 직원의 업무 작업(2026-12-05) — 작업을 만든 직원이 사용 중지·탈퇴하면 그 작업은 아무도 넘기거나 지울 수 없었다.
 * 기관 전체 관리자가 같은 기관 동료에게 넘긴다. 내용은 보이지 않는다(제목·업무·상태만) — 받은 사람이 작업실에서 연다.
 */
interface Orphan { id: string; title: string; workflow: string; status: string; updatedAt: string; ownerName: string | null; ownerWithdrawn: boolean }

const STATUS_LABEL: Record<string, string> = {
  draft: '준비 중', ready: '만들 준비됨', processing: '처리 중', needs_review: '검토 대기', completed: '검토 완료', failed: '실패', archived: '보관됨',
};

export default function WorkOrphans() {
  const flight = useInFlight();
  const [tasks, setTasks] = useState<Orphan[] | null>(null);
  const [unread, setUnread] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await requestJson('/api/admin/work-orphans');
    if (!r.ok) {
      setUnread(true);
      return;
    }
    setUnread(false);
    setTasks(((r.body as { data?: { tasks?: Orphan[] } }).data?.tasks) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const hand = (id: string) =>
    void flight.run('hand', async () => {
      const r = await requestJson(`/api/admin/work-orphans/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, reason }),
      });
      if (!r.ok) return setError(serverErrorText(r.body, '넘기지 못했습니다. 잠시 뒤 다시 시도해 주세요.'));
      setError(null);
      setNotice('넘겼습니다. 받은 직원의 내 작업함에 보입니다.');
      setOpenId(null);
      setEmail('');
      setReason('');
      await load();
    });

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="text-lg font-semibold">떠난 직원의 업무 작업</h2>
      <p className="mt-1 text-sm text-gray-600">
        사용 중지되었거나 탈퇴한 직원이 만든 업무 작업입니다. 같은 기관 동료에게 넘기면 그 직원이 주인이 되어 이어 쓰거나 지웁니다. 관리자에게 내용은 보이지 않습니다.
      </p>
      {notice && <p className="mt-2 text-sm text-green-700">{notice}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {tasks === null ? (
        <p className="mt-2 text-sm text-gray-500">{unread ? '지금 불러오지 못했습니다. 화면을 새로 고쳐 주세요.' : '불러오는 중…'}</p>
      ) : tasks.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">{unread ? '지금 불러오지 못했습니다. 화면을 새로 고쳐 주세요.' : '떠난 직원의 업무 작업이 없습니다.'}</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {tasks.map((t) => (
            <li key={t.id} className="py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 break-all">
                  <span className="font-medium">{t.title}</span>
                  <span className="ml-2 text-gray-500">
                    {t.workflow} · {STATUS_LABEL[t.status] ?? t.status} · 만든 사람 {t.ownerName ?? '(이름 없음)'}({t.ownerWithdrawn ? '탈퇴' : '사용 중지'})
                  </span>
                </span>
                <button
                  onClick={() => {
                    setOpenId(openId === t.id ? null : t.id);
                    setError(null);
                    setNotice(null);
                  }}
                  className="whitespace-nowrap rounded-md border border-gray-300 px-3 py-1 text-sm"
                >
                  {openId === t.id ? '닫기' : '넘기기'}
                </button>
              </div>
              {openId === t.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="받을 직원의 이메일"
                    aria-label="작업을 받을 직원 이메일"
                    className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-1.5"
                  />
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="까닭(5자 이상, 예: 퇴직 — 후임 인계)"
                    aria-label="넘기는 까닭"
                    className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-1.5"
                  />
                  <button
                    onClick={() => hand(t.id)}
                    disabled={flight.running !== null || email.trim() === '' || reason.trim().length < 5}
                    className="whitespace-nowrap rounded-md bg-ws-accent px-3 py-1.5 font-semibold text-white disabled:bg-gray-300"
                  >
                    넘기기
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
