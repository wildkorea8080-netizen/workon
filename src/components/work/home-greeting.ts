/**
 * 업무 홈 인사(2026-12-25) — "홍길동 주무관님, 오늘 어떤 업무를 처리하시겠어요?". 잎 파일(아무것도 가져오지 않는다).
 * 직위는 직원이 '내 정보'에 적은 값이다. 이름을 모르면 예전 제목 그대로 — 지어내지 않는다.
 */
export const HOME_TITLE = '오늘 어떤 업무를 처리하시겠어요?';
/** '자주 쓰는 업무 비서'에 보일 수(예전 3) */
export const HOME_FAVORITE_COUNT = 6;
const NAME_MAX = 20;

function clean(v: string | null | undefined): string {
  const t = typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim() : '';
  const chars = [...t];
  return chars.length > NAME_MAX ? `${chars.slice(0, NAME_MAX).join('')}…` : t;
}

export function homeGreeting(name: string | null | undefined, jobTitle: string | null | undefined): string {
  const who = clean(name).replace(/님$/, '');
  if (!who) return HOME_TITLE;
  const title = clean(jobTitle).replace(/님$/, '');
  return `${title ? `${who} ${title}` : who}님, ${HOME_TITLE}`;
}
