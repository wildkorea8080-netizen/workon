// src/lib/agent-unusable.ts
// 쓸 수 없는 비서의 대화(2026-12-01) — 비서가 지워졌거나 꺼졌거나 공유가 풀린 대화를 열면 내용은 보이는데 이어 물으면 그제야
// '에이전트를 찾을 수 없습니다'(404)·'권한이 없습니다'(403)로 거절됐다(적은 질문은 버려진 줄 안다). 대화를 열 때 서버가 그
// 비서를 지금 쓸 수 있는지 알려 주고, 쓸 수 없으면 입력창을 막고 까닭을 보인다. 화면 공용 잎 파일

export const AGENT_UNUSABLE_NOTE = '이 대화의 비서는 지워졌거나 더 쓸 수 없어 이어 물을 수 없습니다 — 내용은 읽고 복사할 수 있습니다. 새로 물으려면 다른 비서를 고르세요.';
export const AGENT_UNUSABLE_PLACEHOLDER = '이 대화에서는 더 물을 수 없습니다';

/** 대화 응답의 `agent_usable` — 거짓일 때만 막는다(못 읽었거나 없으면 막지 않음 — 서버가 보낼 때 다시 본다) */
export function agentUnusable(v: unknown): boolean {
  return v === false;
}
