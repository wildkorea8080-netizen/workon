// tests/helpers/unawaited-logs.ts
// 기록 쓰기(접속·운영·보안·감사·사용 기록)를 await 없이 부르는 곳 찾기(2026-12-01) — Vercel 함수는 응답을 돌려주면 멈출 수 있어,
// 기다리지 않은 쓰기는 중간에 끊겨 조용히 사라진다(운영에서 슈퍼관리자 로그인 실패 기록이 빈 오류 코드로 빠졌다).
// 같은 줄에서 앞에 await·return이 있거나, 화살표 함수가 돌려주는 값(앞 줄이 => 로 끝나거나 같은 줄의 => 뒤)이면 괜찮다
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

export const LOG_WRITERS = ['logAccess', 'logSystem', 'logSecurityEvent', 'writeAuditRow', 'writeUsageLog'];

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
}

export function findUnawaitedLogs(root = 'src'): string[] {
  const files: string[] = [];
  walk(root, files);
  const hits: string[] = [];
  const call = new RegExp(`\\b(${LOG_WRITERS.join('|')})\\(`, 'g');
  for (const f of files) {
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(import|export (async )?function|async function|function)\b/.test(line)) return;
      if (/^\s*(\/\/|\*)/.test(line)) return;
      call.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = call.exec(line))) {
        const before = line.slice(0, m.index);
        if (/(await|return)\s*(\(\s*)?$/.test(before)) continue;
        if (/=>\s*(\(\s*)?$/.test(before)) continue; // 화살표가 돌려준다
        if (/[.\w]$/.test(before)) continue; // obj.logSystem( · 이름의 일부
        if (/\b(await|return)\b/.test(before) && /\?|&&|\|\||:/.test(before)) continue; // await (a ? logX(..) : ..)
        const prev = (lines.slice(0, i).reverse().find((l) => l.trim() !== '') ?? '').trimEnd();
        if (before.trim() === '' && /=>\s*$/.test(prev)) continue;
        if (before.trim() === '' && /(await|return)\s*$/.test(prev)) continue;
        hits.push(`${f.replace(/\\/g, '/')}:${i + 1}: ${line.trim().slice(0, 100)}`);
      }
    });
  }
  return hits;
}
