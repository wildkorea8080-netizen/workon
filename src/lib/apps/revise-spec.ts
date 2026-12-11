// src/lib/apps/revise-spec.ts
// 입력형 앱 결과 바로 고쳐 달라고 하기(2026-12-11) — 자주 쓰는 요청과 입력 검사. 화면이 읽으므로 아무것도 가져오지 않는다(잎 파일).

/** 고쳐 달라는 글 상한 — 대화 질문 상한(20,000자)보다 훨씬 짧게(고칠 점만 적는 칸) */
export const APP_REVISE_MAX = 2000;

export type AppRevisePreset = { key: string; label: string; prompt: string };

export const APP_REVISE_PRESETS: readonly AppRevisePreset[] = [
  { key: 'shorter', label: '더 짧게', prompt: '앞 결과를 핵심만 남겨 더 짧게 고쳐 주세요. 사실·숫자·날짜는 그대로 두세요.' },
  { key: 'polite', label: '더 정중하게', prompt: '앞 결과를 더 정중하고 격식 있는 말투로 고쳐 주세요. 사실·숫자·날짜는 그대로 두세요.' },
  { key: 'bullets', label: '개조식으로', prompt: '앞 결과를 공문서 개조식(□·○·-)으로 고쳐 주세요. 사실·숫자·날짜는 그대로 두세요.' },
  { key: 'fill', label: '빈칸 줄이기', prompt: '앞 결과의 [확인 필요] 칸 중 작성자·기관 정보로 채울 수 있는 것은 채우고, 채울 수 없는 것만 남겨 다시 써 주세요.' },
];

/** 보낼 글 — 다듬고 비었거나 길면 거절 */
export function reviseMessage(raw: string): { ok: true; text: string } | { ok: false; message: string } {
  const text = raw.normalize('NFC').replace(/[\p{Cf}]/gu, '').trim();
  if (!text) return { ok: false, message: '고칠 점을 적어 주세요.' };
  if (text.length > APP_REVISE_MAX) return { ok: false, message: `고칠 점은 ${APP_REVISE_MAX.toLocaleString('ko-KR')}자까지 적어 주세요.` };
  return { ok: true, text };
}
