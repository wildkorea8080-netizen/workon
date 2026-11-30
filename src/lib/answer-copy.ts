// src/lib/answer-copy.ts
// 답변 복사(2026-11-29) — 답변은 마크다운이라 그대로 복사하면 한글·메일·그룹웨어에 `**굵게**`·`## 제목`·`| 표 |`가 글자로 붙었다.
// 복사할 때 두 벌을 함께 담는다: 서식 글(text/html — 한글·워드·메일 편집기에 붙이면 표가 진짜 표로, 굵게가 굵게로 들어감)과
// 기호를 뗀 글(text/plain — 표는 칸마다 탭이라 엑셀에 붙이면 칸으로 나뉨). 화면 공용 — 서버 모듈을 가져오지 않는다
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';
import { charCount, type CharCount } from '@/lib/char-count';

// mdast 노드의 쓰는 칸만(형식 패키지를 따로 들이지 않으려고 좁게 적는다)
type Node = {
  type: string;
  value?: string;
  depth?: number;
  ordered?: boolean | null;
  start?: number | null;
  spread?: boolean | null;
  checked?: boolean | null;
  url?: string;
  alt?: string | null;
  children?: Node[];
};

export function parseAnswer(markdown: string): Node {
  return fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] }) as unknown as Node;
}

const kids = (n: Node) => n.children ?? [];

// ── 기호를 뗀 글 ──
function inlineText(n: Node): string {
  switch (n.type) {
    case 'text': case 'inlineCode': case 'html': return n.value ?? '';
    case 'break': return '\n';
    case 'image': return n.alt ?? '';
    case 'link': {
      const label = kids(n).map(inlineText).join('');
      return n.url && n.url !== label && /^(https?:|mailto:)/i.test(n.url) ? `${label} (${n.url})` : label;
    }
    case 'footnoteReference': return '';
    default: return kids(n).map(inlineText).join('');
  }
}

function blockText(n: Node, indent = ''): string {
  switch (n.type) {
    case 'paragraph': case 'heading': return indent + inlineText(n).replace(/\n/g, `\n${indent}`);
    case 'code': return (n.value ?? '').split('\n').map((l) => indent + l).join('\n');
    case 'html': return indent + (n.value ?? '');
    case 'thematicBreak': case 'definition': case 'footnoteDefinition': return '';
    case 'blockquote': return kids(n).map((c) => blockText(c, indent)).filter(Boolean).join('\n\n');
    case 'list': {
      let no = n.start ?? 1;
      return kids(n).map((item) => {
        const mark = n.ordered ? `${no++}. ` : '- ';
        const box = item.checked === true ? '[x] ' : item.checked === false ? '[ ] ' : '';
        const parts = kids(item).map((c, i) => (i === 0 && c.type !== 'list' ? blockText(c, '') : blockText(c, `${indent}  `))).filter(Boolean);
        return `${indent}${mark}${box}${parts.join('\n')}`;
      }).join('\n');
    }
    case 'table':
      // 칸 안 탭·줄바꿈은 칸을 밀므로 띄어쓰기로
      return kids(n).map((row) => indent + kids(row).map((cell) => inlineText(cell).replace(/[\t\r\n]+/g, ' ').trim()).join('\t')).join('\n');
    default: return kids(n).map((c) => blockText(c, indent)).filter(Boolean).join('\n\n');
  }
}

// ── 서식 글 ──
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CELL = 'border:1px solid #999;padding:4px 8px;vertical-align:top';

function inlineHtml(n: Node): string {
  const inner = () => kids(n).map(inlineHtml).join('');
  switch (n.type) {
    // 답 속의 HTML 조각은 글자로 — 붙여 넣은 곳에서 실행되거나 꾸며지지 않게
    case 'text': case 'html': return esc(n.value ?? '');
    case 'inlineCode': return `<code>${esc(n.value ?? '')}</code>`;
    case 'break': return '<br>';
    case 'strong': return `<strong>${inner()}</strong>`;
    case 'emphasis': return `<em>${inner()}</em>`;
    case 'delete': return `<s>${inner()}</s>`;
    // 바깥 그림은 끌어오지 않는다 — 설명 글만
    case 'image': return esc(n.alt ?? '');
    case 'link': return n.url && /^(https?:|mailto:)/i.test(n.url) ? `<a href="${esc(n.url)}">${inner()}</a>` : inner();
    case 'footnoteReference': return '';
    default: return inner();
  }
}

function blockHtml(n: Node, tight = false): string {
  const blocks = (list: Node[], t = false) => list.map((c) => blockHtml(c, t)).join('');
  switch (n.type) {
    case 'paragraph': return tight ? inlineHtml(n) : `<p>${inlineHtml(n)}</p>`;
    case 'heading': { const d = Math.min(Math.max(n.depth ?? 1, 1), 6); return `<h${d}>${inlineHtml(n)}</h${d}>`; }
    case 'code': return `<pre>${esc(n.value ?? '')}</pre>`;
    case 'html': return `<p>${esc(n.value ?? '')}</p>`;
    case 'thematicBreak': return '<hr>';
    case 'definition': case 'footnoteDefinition': return '';
    case 'blockquote': return `<blockquote>${blocks(kids(n))}</blockquote>`;
    case 'list': {
      const tag = n.ordered ? 'ol' : 'ul';
      const start = n.ordered && n.start != null && n.start !== 1 ? ` start="${n.start}"` : '';
      const items = kids(n).map((item) => {
        const box = item.checked === true ? '☑ ' : item.checked === false ? '☐ ' : '';
        return `<li>${box}${blocks(kids(item), !n.spread && !item.spread)}</li>`;
      }).join('');
      return `<${tag}${start}>${items}</${tag}>`;
    }
    case 'table': {
      // 한글·워드는 테두리 정보가 없으면 선 없는 표로 붙인다 — 칸마다 선을 적는다. 첫 줄은 머리
      const rows = kids(n).map((row, r) => {
        const tag = r === 0 ? 'th' : 'td';
        const style = r === 0 ? `${CELL};background:#f1f5f9;font-weight:bold` : CELL;
        return `<tr>${kids(row).map((cell) => `<${tag} style="${style}">${inlineHtml(cell)}</${tag}>`).join('')}</tr>`;
      }).join('');
      return `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse">${rows}</table>`;
    }
    default: return blocks(kids(n));
  }
}

/** 답변 마크다운 → 붙여 넣을 두 벌. 표는 html에서 선 있는 표, text에서 탭으로 나눈 줄 */
export function answerCopy(markdown: string): { html: string; text: string } {
  const root = parseAnswer(markdown);
  const text = kids(root).map((c) => blockText(c)).filter((s) => s !== '').join('\n\n').trim();
  const html = `<div>${kids(root).map((c) => blockHtml(c)).join('')}</div>`;
  return { html, text };
}

/** 붙여 넣을 글(기호를 뗀 글)의 글자 수 — 화면에 '마크다운 기호까지 센 수'를 보이지 않게 복사와 같은 글로 센다 */
export function answerCharCount(markdown: string): CharCount {
  return charCount(answerCopy(markdown).text);
}

type ClipLike ={ write?: (items: unknown[]) => Promise<void>; writeText?: (t: string) => Promise<void> };
type ItemCtor = new (items: Record<string, Blob>) => unknown;

/**
 * 클립보드에 두 벌을 함께 넣는다. 서식 글을 받지 않는 브라우저면 기호를 뗀 글만. 둘 다 못 하면 false(화면이 알린다)
 */
export async function copyAnswer(
  markdown: string,
  clip: ClipLike | undefined = (globalThis as { navigator?: { clipboard?: ClipLike } }).navigator?.clipboard,
  Item: ItemCtor | undefined = (globalThis as { ClipboardItem?: ItemCtor }).ClipboardItem,
): Promise<boolean> {
  const { html, text } = answerCopy(markdown);
  if (clip?.write && Item) {
    try {
      await clip.write([new Item({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      return true;
    } catch { /* 아래 글만 넣기로 */ }
  }
  if (clip?.writeText) {
    try { await clip.writeText(text); return true; } catch { /* 아래 */ }
  }
  return false;
}

export const COPY_FAILED_TEXT = '복사하지 못했습니다 — 답을 직접 골라 복사해 주세요.';
