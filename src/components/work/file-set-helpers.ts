// 업무 입력 보이기 규칙 — 화면(업무 카드·새 작업·작업실 원자료)이 함께 쓰는 순수 함수. 아무것도 import하지 않는다.
// tests/work-currentize-ui.test.ts가 고정한다.

/**
 * 화면에 보일 업무 입력. 현행화하지 않는 업무(usesCurrentizeWhenPrior가 아님)는 '작년 파일'(file-set 'prior')을 뺀다 —
 * 올려도 실행기가 읽지 않으므로(sources.loadSourceExtracts가 작년 파일을 뺀다) 고를 수 있게 두면 직원이 현행화를 기대한다
 */
export function inputsFor<T extends { key: string; type: string }>(inputs: T[], currentizes: boolean): T[] {
  return currentizes ? inputs : inputs.filter((i) => !(i.type === 'file-set' && i.key === 'prior'));
}

/**
 * 작업실 '올릴 자료'가 처음 고를 칸(2026-12-04) — 첫 필수 파일 입력, 없으면 첫 파일 입력. 맨 앞이 선택 칸('작년 파일')인
 * 업무(보고서)에서 직원이 칸을 바꾸지 않고 근거 자료를 올리면 작년 파일로 들어가 작업이 '입력 필요'에 머물렀다
 */
export function defaultFileSetKey<T extends { key: string; required?: boolean }>(fileSets: T[]): string {
  return (fileSets.find((i) => i.required) ?? fileSets[0])?.key ?? '';
}
