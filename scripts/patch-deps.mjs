/**
 * 파일 읽기 라이브러리가 '처리되지 않은 거부'를 남기는 두 곳을 고친다 — npm install 뒤(postinstall)와 빌드 전(prebuild)에 돈다.
 *
 * 처리기가 없는 Node는 처리되지 않은 거부를 만나면 프로세스를 끝낸다 — 첨부 읽기가 오류를 잡아 '읽지 못함'으로 답해도
 * 같은 서버 인스턴스의 다른 직원 요청까지 끊긴다(2026-12-15 확인). 여러 번 돌려도 안전하다. `tests/batch-0443.test.ts`가 확인한다.
 *
 * 1. pdf.js(pdf-parse에 묶인 네 판) 워커의 GetTextContent 처리기 — 쪽 글 뽑기 실패를 받는 쪽(sink)에 넘긴 뒤
 *    `throw reason;`으로 다시 던진다. 깨진 PDF 209개 중 10개가 그랬다 → 다시 던지는 줄을 뗀다.
 * 2. mammoth(워드) XML 읽기 — sax가 오류를 알리면 약속을 거부한 뒤, 이어 부르는 close()가 같은 오류를 다시 던져
 *    거부한 약속을 돌려주지 못한다. XML이 깨진 워드 300개 중 299개가 그랬다(첨부 읽기·양식 대체 목차 둘 다) →
 *    write/close를 try로 감싸 거부한 약속을 그대로 돌려준다.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PDFJS_MARK = '/* workon: 다시 던지지 않음 */';
export const MAMMOTH_MARK = '/* workon: 오류는 위 약속으로 */';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function patchFile(file, label, apply) {
  if (!existsSync(file)) return;
  const src = readFileSync(file, 'utf8');
  const { out, count } = apply(src);
  if (count > 0 && out !== src) {
    writeFileSync(file, out);
    console.log(`[patch-deps] ${label}: ${count}곳`);
  }
}

// 1. pdf.js
const pdfBase = join(root, 'node_modules', 'pdf-parse', 'lib', 'pdf.js');
if (existsSync(pdfBase)) {
  for (const version of readdirSync(pdfBase)) {
    patchFile(join(pdfBase, version, 'build', 'pdf.worker.js'), `pdf.js ${version}`, (src) => {
      let count = 0;
      const out = src.replace(/sink\.error\(reason\);(\s*)throw reason;/g, (_m, space) => {
        count++;
        return `sink.error(reason);${space}${PDFJS_MARK}`;
      });
      return { out, count };
    });
  }
}

// 2. mammoth
patchFile(join(root, 'node_modules', 'mammoth', 'lib', 'xml', 'reader.js'), 'mammoth xml', (src) => {
  if (src.includes(MAMMOTH_MARK)) return { out: src, count: 0 };
  const before = 'parser.write(xmlString).close();';
  if (!src.includes(before)) return { out: src, count: 0 };
  const after = `try { parser.write(xmlString).close(); } catch (error) { ${MAMMOTH_MARK} if (!finished) { finished = true; deferred.reject(error); } }`;
  return { out: src.replace(before, after), count: 1 };
});
