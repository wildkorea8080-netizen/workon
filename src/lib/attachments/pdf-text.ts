/**
 * PDF 쪽의 글 조각(pdf.js getTextContent)을 글로 잇는다 — pdf-parse 기본 렌더러를 대신한다.
 *
 * 기본 렌더러는 같은 줄의 조각을 사이 없이 붙여, 한글로 만든 PDF의 표에서 이웃 칸의 숫자가 하나로 붙었다
 * ('1,200'과 '300' → '1,200300', 2026-12-14 실제 한글 PDF로 찾음 — 모델이 1,200,300으로 읽을 수 있다).
 * 이제 같은 줄에서 앞 조각 끝과 다음 조각 사이가 글자 크기의 1/5보다 넓으면 띄어 쓴다(칸 사이 여백은 글자 크기의 0.4쯤,
 * 낱말 안 조각 사이는 0). 줄 가르기(y가 바뀌면 줄바꿈)는 기본 렌더러와 같다. 아무것도 import하지 않는다.
 */
export interface PdfTextItem {
  str: string;
  /** [a, b, c, d, x, y] */
  transform: number[];
  /** 쪽 단위 폭 — 없으면 띄어쓰기를 판정하지 않는다 */
  width?: number;
}

/** 이 비율보다 넓은 틈은 띄어 쓴다 */
export const PDF_GAP_RATIO = 0.2;

export function joinPdfItems(items: readonly PdfTextItem[]): string {
  let text = '';
  let lastY: number | undefined;
  let lastEnd: number | undefined;
  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    const t = Array.isArray(item.transform) ? item.transform : [];
    const x = Number(t[4]);
    const y = Number(t[5]);
    if (lastY === undefined) {
      text += str;
    } else if (y !== lastY) {
      text += `\n${str}`;
    } else {
      const size = Math.hypot(Number(t[0]) || 0, Number(t[1]) || 0);
      const gap = lastEnd === undefined || !Number.isFinite(x) ? 0 : x - lastEnd;
      const spaced = gap > Math.max(size * PDF_GAP_RATIO, 1) && !/\s$/.test(text) && !/^\s/.test(str) && str !== '';
      text += (spaced ? ' ' : '') + str;
    }
    lastY = y;
    lastEnd = typeof item.width === 'number' && Number.isFinite(item.width) && Number.isFinite(x) ? x + item.width : undefined;
  }
  return text;
}
