/**
 * 글 파일(TXT·CSV)의 바이트를 글로 — 첨부 본문 읽기와 CSV 표 읽기가 함께 쓴다. 아무것도 import하지 않는다.
 *
 * 순서: BOM(UTF-8·UTF-16 LE/BE) → BOM 없는 UTF-16(영문·숫자 자리마다 0 바이트가 한쪽에 몰림) → UTF-8 → 깨지면 EUC-KR.
 * 엑셀의 '유니코드 텍스트'·메모장의 'UTF-16' 저장은 UTF-16 LE라(2026-12-14 실제 엑셀 파일로 찾음) 예전에는
 * UTF-8로도 EUC-KR로도 깨진 글이 그대로 모델에 갔다. 공공기관 글 파일은 EUC-KR도 흔하다(엑셀 'CSV(쉼표로 분리)').
 */
export function decodeTextFile(bytes: Uint8Array): string {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return decode('utf-8', b.subarray(3));
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return decode('utf-16le', b.subarray(2));
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return decode('utf-16be', b.subarray(2));
  const guess = utf16Guess(b);
  if (guess) return decode(guess, b);
  const text = decode('utf-8', b);
  if (!text.includes('�')) return text;
  try {
    return new TextDecoder('euc-kr').decode(b);
  } catch {
    // euc-kr 디코더가 없는 런타임이면 UTF-8 결과를 쓴다
    return text;
  }
}

function decode(label: string, b: Uint8Array): string {
  return new TextDecoder(label).decode(b).replace(/^﻿/, '');
}

/** BOM 없는 UTF-16 — 앞 4KB에서 짝·홀 자리의 0 바이트 비율로 가른다(UTF-8·EUC-KR 글에는 0 바이트가 거의 없다) */
function utf16Guess(b: Uint8Array): 'utf-16le' | 'utf-16be' | null {
  const n = Math.min(b.length - (b.length % 2), 4096);
  if (n < 4) return null;
  let evenZero = 0;
  let oddZero = 0;
  for (let i = 0; i < n; i += 2) {
    if (b[i] === 0) evenZero += 1;
    if (b[i + 1] === 0) oddZero += 1;
  }
  const pairs = n / 2;
  if (oddZero / pairs >= 0.3 && evenZero / pairs < 0.05) return 'utf-16le';
  if (evenZero / pairs >= 0.3 && oddZero / pairs < 0.05) return 'utf-16be';
  return null;
}
