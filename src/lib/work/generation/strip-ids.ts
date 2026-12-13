// src/lib/work/generation/strip-ids.ts
// 칸 글에서 내부 원자료 id(UUID) 걷어내기(2026-12-13) — 아무것도 import하지 않는 잎 파일.
//
// 모델은 원자료를 `[원자료 시작 id=<uuid> 이름=…]` 머리표로 받는데, 실제 모델로 'FAQ 초안'을 돌리자 개요에
// '「가상-이용안내.txt」(원자료 046e4908-7214-…)를 근거로 하며'처럼 id를 문서 본문에 옮겨 적었다. 결과는 한글 파일에 그대로
// 들어가 기관 밖으로 나간다. 지시문에도 금지를 적지만 프로그램이 한 번 더 걷어낸다. 근거는 evidence 칸에 따로 있다.

const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const PREFIX = '(?:(?:원자료|자료|근거|출처)\\s*)?(?:id\\s*[=:：]?\\s*)?';
// 괄호째: '(원자료 <uuid>)', '(id=<uuid>, <uuid>)'
const WRAPPED = new RegExp(`\\s*[(（\\[]\\s*${PREFIX}${UUID}(?:\\s*[,·、]\\s*${PREFIX}${UUID})*\\s*[)）\\]]`, 'g');
// 괄호 없이: '원자료 id=<uuid>', '<uuid>'
const BARE = new RegExp(`${PREFIX}${UUID}`, 'g');

/** 칸 글에서 UUID 꼴의 내부 id를 걷어낸다(괄호·'원자료 id=' 앞말과 함께). 줄바꿈은 그대로 */
export function stripInternalIds(text: string): string {
  if (!new RegExp(UUID).test(text)) return text;
  return text
    .replace(WRAPPED, '')
    .replace(BARE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.)」』])/g, '$1')
    .replace(/[ \t]+$/gm, '');
}
