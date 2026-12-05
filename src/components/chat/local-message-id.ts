// 대화 화면에서 아직 저장 전인 말풍선의 id(2026-12-04) — 아무것도 import하지 않음
// 예전에는 질문 말풍선이 `Date.now()`, 답 말풍선이 `Date.now() + 1`이었다. '답변 다시 받기'·'다듬기'는 질문 말풍선을
// setMessages 갱신 함수 안에서 만들어(갱신 함수는 나중에 돈다) 그 시각이 답 id와 같아질 수 있었고, 그러면 흘러나오는 답이
// 질문 말풍선까지 덮어 '질문 고쳐 묻기'가 답 글을 입력창에 넣었다(운영 화면 점검에서 찾음). 시각이 아니라 순번으로 가른다

let seq = 0;

/** 한 화면 안에서 겹치지 않는 말풍선 id — 저장된 메시지 id(uuid)와도 겹치지 않는 꼴 */
export function localMessageId(): string {
  seq += 1;
  return `local-${Date.now().toString(36)}-${seq}`;
}
