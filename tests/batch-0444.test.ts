/**
 * 0444 — 시민이 창을 닫으면 사용 기록이 빠지던 것 (2026-12-15)
 *
 * 시민 상담 SSE 라우트(시민 창·관리자 미리 물어보기)는 받는 쪽이 끊긴 뒤 `enqueue`가 던지면 for-await를 빠져나가
 * 답 생성기를 그 자리에서 닫았다 — 그 뒤의 사용 기록(기관 예산·월 토큰)과 상담 기록 마무리를 건너뛰었다.
 * 이제 `publicAskSse`가 끊긴 뒤에도 사건을 끝까지 읽는다(직원 대화 `/api/chat`과 같은 규칙).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { publicAskSse } from '@/lib/public-ask/sse';

describe('publicAskSse', () => {
  it('받는 쪽이 끊어도 생성기를 끝까지 돌린다 — 끝의 기록이 남는다', async () => {
    let logged = false;
    let finished = false;
    async function* answer() {
      try {
        for (let i = 0; i < 5; i++) {
          yield { type: 'delta', text: `조각${i}` };
          await new Promise((r) => setTimeout(r, 5));
        }
        logged = true; // 서비스의 logUsage·finish 자리
        yield { type: 'done' };
      } finally {
        finished = true;
      }
    }
    const reader = publicAskSse(answer()).getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('조각0');
    await reader.cancel(); // 시민이 창을 닫음
    await new Promise((r) => setTimeout(r, 100));
    expect(logged).toBe(true);
    expect(finished).toBe(true);
  });

  it('끝까지 받으면 모든 사건을 보내고 닫는다, 생성기가 던지면 안내 사건', async () => {
    async function* ok() {
      yield { type: 'delta', text: '가' };
      yield { type: 'done' };
    }
    expect(await new Response(publicAskSse(ok())).text()).toBe('data: {"type":"delta","text":"가"}\n\ndata: {"type":"done"}\n\n');
    async function* broken() {
      yield { type: 'delta', text: '가' };
      throw new Error('업체 오류');
    }
    const text = await new Response(publicAskSse(broken())).text();
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('업체 오류');
  });
});

describe('서버의 SSE 쓰기는 끊김을 견딘다', () => {
  it('src/app/api·src/lib의 controller.enqueue는 try 안에서만', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name)) files.push(p);
      }
    };
    walk(join(process.cwd(), 'src', 'app', 'api'));
    walk(join(process.cwd(), 'src', 'lib'));
    const bad: string[] = [];
    for (const f of files) {
      const lines = readFileSync(f, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (!line.includes('controller.enqueue(')) return;
        const near = lines.slice(Math.max(0, i - 2), i + 1).join('\n');
        if (!/try\s*\{/.test(near)) bad.push(`${relative(process.cwd(), f)}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
