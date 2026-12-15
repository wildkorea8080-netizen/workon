/**
 * 시간 제한을 건 fetch — Supabase 클라이언트(서버·화면)와 Edge 미들웨어가 쓴다. 잎 파일(아무것도 import하지 않음 — Edge에서도 돈다).
 *
 * 2026-12-15: 바깥 호출마다 시간 제한을 두었는데(시험 0440) Supabase 클라이언트는 fetch를 안에서 불러 빠져 있었다 —
 * DB·저장소·인증이 답하지 않으면 모든 요청이 함수 시간 제한(최대 300초)까지 묶이고, 미들웨어는 모든 화면 요청을 붙잡았다.
 * 끊기면 호출한 쪽이 읽기 실패로 받는다(503 '잠시 뒤 다시'·미들웨어의 마지막 값). 부른 쪽이 준 signal도 그대로 따른다.
 */

export type TimeoutFor = number | ((url: string) => number);

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function timedFetch(timeout: TimeoutFor, base?: FetchFn): FetchFn {
  return (input, init) => {
    const call = base ?? fetch;
    const ms = typeof timeout === 'number' ? timeout : timeout(urlOf(input));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`요청 시간 초과(${Math.round(ms / 1000)}초)`)), ms);
    const outer = init?.signal;
    const onAbort = () => controller.abort(outer?.reason);
    if (outer) {
      if (outer.aborted) controller.abort(outer.reason);
      else outer.addEventListener('abort', onAbort, { once: true });
    }
    return call(input, { ...init, signal: controller.signal }).finally(() => {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onAbort);
    });
  };
}

/** DB(REST·RPC)·인증 30초, 저장소(파일 올리기·내려받기) 120초 */
export const SUPABASE_REST_TIMEOUT_MS = 30_000;
export const SUPABASE_STORAGE_TIMEOUT_MS = 120_000;
export const supabaseTimeout = (url: string) => (url.includes('/storage/v1/') ? SUPABASE_STORAGE_TIMEOUT_MS : SUPABASE_REST_TIMEOUT_MS);

/** 미들웨어는 모든 화면 요청 앞에서 돈다 — 짧게(넘으면 기존 규칙대로 마지막 값·열림/닫힘) */
export const MIDDLEWARE_DB_TIMEOUT_MS = 5_000;
