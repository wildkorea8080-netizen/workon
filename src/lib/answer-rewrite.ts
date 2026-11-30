// src/lib/answer-rewrite.ts
// 답 바로 다듬기(2026-12-01) — 공무원은 받은 답을 보고서·공문에 옮기기 전에 거의 매번 "더 짧게"·"개조식으로"·"음슴체로"·
// "표로"를 다시 쳐서 물었다(자주 쓰는 문구는 골라 넣고 보내는 두 단계). 마지막 답 아래 단추 하나로 그 이어지는 질문을 보낸다.
// 보내는 것은 평범한 질문과 같다(같은 대화·같은 필터·같은 기록) — 서버에 새 길이 없다. 화면 공용 잎 파일 — 아무것도 import하지 않는다
//
// 지시 글은 공백 빼고 40자 이하로 둔다: 문서 찾기는 짧은 이어지는 질문이 근거를 못 찾으면 바로 앞 질문과 묶어 다시 찾으므로
// (`FOLLOW_UP_MAX_CHARS`), 다듬은 답도 앞 답과 같은 근거를 받는다

export type AnswerRewrite = { key: string; label: string; prompt: string };

export const ANSWER_REWRITES: readonly AnswerRewrite[] = [
  { key: 'shorter', label: '더 짧게', prompt: '앞 답을 핵심만 남겨 절반 길이로 줄여 주세요. 숫자·근거 번호는 그대로.' },
  { key: 'bullets', label: '개조식으로', prompt: '앞 답을 공문서 개조식(□·○·-)으로 바꿔 주세요. 내용·숫자는 그대로.' },
  { key: 'eum', label: '음슴체로', prompt: '앞 답을 음슴체(~함, ~임)로 바꿔 주세요. 내용·숫자는 그대로.' },
  { key: 'table', label: '표로', prompt: '앞 답을 표로 정리해 주세요. 내용·숫자는 그대로.' },
];

export const ANSWER_REWRITE_HINT = '이 답을 바로 다듬어 달라고 다시 묻습니다(새 질문으로 남음)';
