// src/lib/session-ended.ts
// 로그인이 끝난 뒤 보낸 질문(2026-12-01) — 비밀번호를 바꾸거나 권한·소속이 바뀌거나 기관 계정에서 로그아웃되면 서버가 그 로그인을
// 끝내고(미들웨어) 대화 요청은 401로 거절된다. 그때 화면은 보낼 때 이미 비운 입력창을 그대로 둬, 다시 로그인하고 나면 적은 질문이
// 사라져 있었다. 질문을 입력창에 되돌려(쓰던 질문 지키기 — 이 탭에 남아 다시 로그인해도 같은 대화를 열면 되살아남) 까닭과
// '다시 로그인'을 보인다. 화면 공용 잎 파일 — 아무것도 import하지 않는다

export const LOGIN_AGAIN_LABEL = '다시 로그인';

/** 대화 요청의 401 — 서버가 준 까닭(미들웨어가 정한 문구) 뒤에 질문을 되돌렸다고 덧붙인다 */
export function sessionEndedText(serverMessage: string | null | undefined, restored: boolean): string {
  const why = serverMessage?.trim() || '로그인이 끝났습니다. 다시 로그인해 주세요.';
  return restored
    ? `${why} 보내려던 질문은 입력창에 되돌려 두었습니다 — 다시 로그인한 뒤 이 대화를 열어 보내 주세요.`
    : why;
}

/** 입력창에 되돌릴 글 — 그사이 적은 글이 있으면 덮지 않는다(null) */
export function questionToRestore(current: string, sent: string): string | null {
  if (current.trim()) return null;
  return sent.trim() ? sent : null;
}
