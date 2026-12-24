/**
 * 파일용 개인정보 검사기(2026-12-24, A1) — 올리는 파일의 글에서 **번호 꼴** 개인정보를 찾아 종류별 건수만 돌려준다.
 *
 * 질문 필터(`filter.ts`)를 쓰지 않는 까닭: 그 규칙은 긴 숫자·날짜·주소까지 막아 예산표·규정 파일이 올라가지 않는다.
 * 여기서는 값을 한 번 더 보는 규칙만 쓴다 —
 *  - 주민·외국인등록번호: 앞 여섯 자리가 날짜이고 뒤 첫 자리가 1~8. 사이 글자는 줄표(앞뒤 공백 한 칸까지)나 공백 한 칸만
 *    (탭·줄바꿈·`|`는 표의 칸 경계 — 날짜 열 `900101` 옆 금액 열 `1234567`이 걸리지 않게). 붙여 쓴 13자리는 검증 숫자가 맞고,
 *    파일의 날짜꼴 13자리 가운데 둘 이상·절반 이상이 맞을 때만(하나뿐이면 맞으면 — 일련번호가 줄줄이 든 표가 걸리지 않게)
 *  - 카드번호: 16자리·발급사 첫 자리(3·4·5·6·9)·검증식(Luhn). 줄표로 쓴 꼴은 그대로, 띄우거나 붙여 쓴 꼴은 위와 같은 비율 규칙
 *  - 휴대전화: 서로 다른 번호가 3개 이상일 때만(규정 문서의 담당자 연락처 한두 개는 막지 않는다). 띄우거나 붙여 쓴 꼴은 010만
 *  - 전각 숫자·전각 줄표는 반각으로 맞춰 본다(NFKC)
 *
 * **찾은 값은 돌려주지 않는다** — 응답·화면·기록에 번호가 실리지 않게 종류와 건수만.
 * 아무것도 가져오지 않는 잎 파일이다(브라우저에서도 돈다 — 로컬 폴더 검사가 같은 파일을 쓴다).
 * 한계: 이름·주소·계좌번호는 보지 않는다. 2020년 10월 뒤 출생자의 붙여 쓴 주민등록번호는 검증 숫자가 없어 잡지 못한다.
 */

export type PiiKind = 'resident_number' | 'card_number' | 'mobile_phone';

export interface PiiFinding {
  kind: PiiKind;
  count: number;
}

/** 서로 다른 휴대전화 번호가 이만큼 있어야 막는다 */
export const PII_MOBILE_MIN = 3;

export const PII_KIND_LABEL: Record<PiiKind, string> = {
  resident_number: '주민등록번호 꼴',
  card_number: '카드번호 꼴',
  mobile_phone: '휴대전화 번호',
};

/** 문서 목록·비서 문서 탭 — 글을 읽지 못해 검사하지 못한 문서의 표시 */
export const PII_CHECK_SKIPPED_NOTE = '개인정보 검사 못 함';

const BIRTH = '\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])';
// 사이 글자: 줄표(앞뒤 공백 한 칸까지) 또는 공백 한 칸 — \s를 쓰지 않는다(탭·줄바꿈은 표의 칸 경계)
const RESIDENT_SEPARATED = new RegExp(`(?<!\\d)${BIRTH}(?: ?[-–—] ?| )[1-8]\\d{6}(?!\\d)`, 'g');
const RESIDENT_JOINED = new RegExp(`(?<!\\d)${BIRTH}[1-8]\\d{6}(?!\\d)`, 'g');
// 카드: 줄표로 쓴 꼴은 그대로, 공백 한 칸씩 띄우거나 붙여 쓴 꼴은 일련번호와 가르려고 따로 모은다(세 틈의 사이 글자가 같아야 한다)
const CARD_HYPHEN = /(?<![\d-])\d{4}-\d{4}-\d{4}-\d{4}(?![\d-])/g;
const CARD_LOOSE = /(?<![\d-])\d{4}( ?)\d{4}\1\d{4}\1\d{4}(?![\d-])/g;
// 휴대전화: 줄표로 쓴 꼴은 010·011·016~019, 띄우거나 붙여 쓴 꼴은 010 + 8자리만
// (0으로 시작하는 10·11자리 예산 코드 `0110101001`이 옛 번호 꼴로 걸리지 않게 — 두 틈의 사이 글자가 같아야 한다)
const MOBILE_HYPHEN = /(?<!\d)01[016789]-\d{3,4}-\d{4}(?!\d)/g;
const MOBILE_010 = /(?<!\d)010( ?)\d{4}\1\d{4}(?!\d)/g;

const RESIDENT_WEIGHTS = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5];

/** 붙여 쓴 13자리의 검증 숫자 — 내국인 식 또는 외국인 식 */
function residentChecksumOk(digits: string): boolean {
  if (digits.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += (digits.charCodeAt(i) - 48) * RESIDENT_WEIGHTS[i];
  const last = digits.charCodeAt(12) - 48;
  return last === (11 - (sum % 11)) % 10 || last === (13 - (sum % 11)) % 10;
}

/** 카드번호 검증식(Luhn) */
function luhnOk(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/**
 * 검증 숫자가 맞은 것이 '진짜 번호'로 볼 만큼인가 — 일련번호도 우연히 맞기 때문에 꼴이 같은 후보 전체와 견준다.
 * 후보가 하나뿐이면 가를 수 없어 맞으면 막는다. 둘 이상이면 **둘 이상이 맞고 절반 이상**일 때만
 * (진짜 번호 목록은 모두 맞고, 일련번호 열은 맞는 비율이 낮다).
 */
function likelyReal(valid: number, total: number): boolean {
  if (total === 1) return valid === 1;
  return valid >= 2 && valid * 2 >= total;
}

function digitsOf(match: string): string {
  return match.replace(/\D/g, '');
}

/** 규칙에 맞은 것 중 받아들인 것의 서로 다른 값(숫자만) */
function distinct(text: string, pattern: RegExp, accept: (digits: string) => boolean, into: Set<string>): void {
  for (const m of text.match(pattern) ?? []) {
    const digits = digitsOf(m);
    if (accept(digits)) into.add(digits);
  }
}

/** 막을 개인정보의 종류별 건수(서로 다른 값). 없으면 빈 배열 — 값 자체는 돌려주지 않는다 */
export function scanPii(text: string): PiiFinding[] {
  if (typeof text !== 'string' || text.length === 0) return [];
  // 보이지 않는 서식 글자를 끼워(900101\u200B-1234567) 피하지 못하게 빼고, 전각 숫자·전각 줄표(９００１０１－…)는 반각으로 맞춘다
  const visible = text.replace(/\p{Cf}/gu, '').normalize('NFKC');

  const residents = new Set<string>();
  distinct(visible, RESIDENT_SEPARATED, () => true, residents);
  // 붙여 쓴 13자리 — 날짜로 시작하는 접수번호·관리번호도 다섯에 하나쯤은 우연히 검증 숫자가 맞는다(식이 둘이라).
  // 진짜 번호 목록은 모두 맞으므로 `likelyReal`로 가른다
  const joined = new Set<string>();
  distinct(visible, RESIDENT_JOINED, () => true, joined);
  const joinedValid = Array.from(joined).filter(residentChecksumOk);
  if (likelyReal(joinedValid.length, joined.size)) for (const d of joinedValid) residents.add(d);

  const cardShape = (d: string) => d.length === 16 && '34569'.includes(d[0]);
  const cards = new Set<string>();
  distinct(visible, CARD_HYPHEN, (d) => cardShape(d) && luhnOk(d), cards);
  // 띄우거나 붙여 쓴 16자리 — 일련번호 열에 하나쯤은 검증식이 우연히 맞는다(연속한 수 열에 하나). 같은 규칙으로 가른다
  const loose = new Set<string>();
  distinct(visible, CARD_LOOSE, cardShape, loose);
  const looseValid = Array.from(loose).filter(luhnOk);
  if (likelyReal(looseValid.length, loose.size)) for (const d of looseValid) cards.add(d);

  const mobiles = new Set<string>();
  distinct(visible, MOBILE_HYPHEN, () => true, mobiles);
  distinct(visible, MOBILE_010, () => true, mobiles);

  const findings: PiiFinding[] = [];
  if (residents.size > 0) findings.push({ kind: 'resident_number', count: residents.size });
  if (cards.size > 0) findings.push({ kind: 'card_number', count: cards.size });
  if (mobiles.size >= PII_MOBILE_MIN) findings.push({ kind: 'mobile_phone', count: mobiles.size });
  return findings;
}

/** 종류와 건수를 한 줄로 — `주민등록번호 꼴 2곳, 휴대전화 번호 5개` */
export function piiFindingsText(findings: PiiFinding[]): string {
  return findings.map((f) => `${PII_KIND_LABEL[f.kind]} ${f.count}${f.kind === 'mobile_phone' ? '개' : '곳'}`).join(', ');
}

/** 막은 까닭 — `what`은 '올리지 않았습니다'·'붙이지 않았습니다'·'담지 않았습니다' */
export function piiBlockMessage(findings: PiiFinding[], what: string): string {
  const last = findings[findings.length - 1];
  // '…곳이 있어' / '…개가 있어'
  const particle = last && last.kind === 'mobile_phone' ? '가' : '이';
  return `${piiFindingsText(findings)}${particle} 있어 ${what}. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.`;
}
