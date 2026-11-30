// src/lib/tab-signal.ts
// 다른 탭에서 답을 기다릴 때(2026-11-30) — 입력형 앱 실행은 몇 분 걸려 직원은 그동안 다른 탭에서 일하는데,
// 답이 끝났는지 알려면 탭을 몇 번이고 다시 열어 봐야 했다. 이 탭이 가려져 있는 동안 답이 끝나면 탭 제목 앞에 표시를 달고,
// 다시 이 탭을 보면 원래 제목으로 돌린다. 알림 권한을 묻지 않는다(브라우저 알림은 기관 PC 정책에 막히기 쉽다).
// 아무것도 import하지 않는 잎 파일

export const TAB_DONE_MARK = '✔ 답변 완료 · ';
export const TAB_ERROR_MARK = '⚠ 답변 오류 · ';

type DocLike = {
  hidden: boolean;
  title: string;
  addEventListener: (type: 'visibilitychange', fn: () => void) => void;
  removeEventListener: (type: 'visibilitychange', fn: () => void) => void;
};

/** 표시를 뗀 제목 — 이미 달린 표시 위에 또 달지 않게 */
export function baseTitle(title: string): string {
  let t = title;
  for (;;) {
    if (t.startsWith(TAB_DONE_MARK)) t = t.slice(TAB_DONE_MARK.length);
    else if (t.startsWith(TAB_ERROR_MARK)) t = t.slice(TAB_ERROR_MARK.length);
    else return t;
  }
}

/**
 * 답이 끝났을 때 부른다. 이 탭을 보고 있으면 아무것도 하지 않는다. 가려져 있으면 제목 앞에 표시를 달고,
 * 이 탭을 다시 볼 때 표시를 뗀다. 돌려준 함수를 부르면 바로 뗀다
 */
export function signalAnswerFinished(
  failed: boolean,
  doc: DocLike | undefined = (globalThis as { document?: DocLike }).document,
): () => void {
  if (!doc || !doc.hidden) return () => {};
  const base = baseTitle(doc.title);
  doc.title = `${failed ? TAB_ERROR_MARK : TAB_DONE_MARK}${base}`;
  const clear = () => {
    doc.removeEventListener('visibilitychange', onVisible);
    if (doc.title.startsWith(TAB_DONE_MARK) || doc.title.startsWith(TAB_ERROR_MARK)) doc.title = baseTitle(doc.title);
  };
  const onVisible = () => { if (!doc.hidden) clear(); };
  doc.addEventListener('visibilitychange', onVisible);
  return clear;
}
