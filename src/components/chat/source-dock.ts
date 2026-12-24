// 근거를 원본과 나란히 보기(2026-12-24, A3) — 넓은 화면에서 근거 창이 화면을 덮지 않고 오른쪽 절반에 붙는다.
// 화면이 읽는 값과 순수 함수만 둔다. 아무것도 가져오지 않는다.

/** 이 너비부터 붙는 창 — Tailwind `xl`(1280px)과 같아야 한다(여백 클래스가 `xl:`로 걸린다) */
export const SOURCE_DOCK_MIN_WIDTH = 1280;
/** 붙는 창의 너비 */
export const SOURCE_DOCK_WIDTH_CLASS = 'w-[min(45vw,760px)]';
/** 근거가 열려 있을 때 대화 쪽이 두는 오른쪽 여백 — 붙는 창이 그 자리에 온다(좁은 화면에서는 걸리지 않는다) */
export const SOURCE_DOCK_PAD_CLASS = 'xl:pr-[min(45vw,760px)]';

/** 확장자로 PDF인지 — PDF만 창 안에 원본을 띄운다(다른 형식을 프레임에 넣으면 내려받기가 된다) */
export function isPdfName(fileName: string | null | undefined): boolean {
  return typeof fileName === 'string' && /\.pdf$/i.test(fileName.trim());
}

export type DocText = { ok: true; data: { fileName?: string; text: string; truncated: boolean } } | { ok: false; message: string };

/** 이 탭이 기억하는 문서 글 수 — 같은 문서의 다른 근거를 눌러도 다시 읽지 않게 */
export const DOC_TEXT_CACHE_MAX = 20;
export const DOC_TEXT_FAILED = '원문을 불러오지 못했습니다.';

const cache = new Map<string, Promise<DocText>>();

/** 시험용 — 기억을 비운다 */
export function clearDocTextCache(): void {
  cache.clear();
}

/**
 * 문서 글 읽기 — 같은 주소는 한 번만 부른다(함께 온 요청도 하나로). 실패는 기억하지 않는다(다시 누르면 다시 읽는다).
 * 20개를 넘으면 오래된 것부터 잊는다. 던지지 않는다
 */
export function loadDocText(key: string, fetcher: () => Promise<DocText>): Promise<DocText> {
  const hit = cache.get(key);
  if (hit) return hit;
  const pending: Promise<DocText> = fetcher()
    .catch((): DocText => ({ ok: false, message: DOC_TEXT_FAILED }))
    .then((result) => {
      if (!result.ok && cache.get(key) === pending) cache.delete(key);
      return result;
    });
  cache.set(key, pending);
  while (cache.size > DOC_TEXT_CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return pending;
}
