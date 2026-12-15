/**
 * 0445 — Supabase·미들웨어 DB 읽기의 시간 제한 (2026-12-15)
 *
 * 바깥 호출마다 시간 제한을 두었는데(0440) Supabase 클라이언트는 fetch를 안에서 불러 빠져 있었다 — DB·저장소·인증이
 * 답하지 않으면 모든 요청이 함수 시간 제한(최대 300초)까지 묶이고, 미들웨어는 모든 화면 요청을 붙잡았다.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { supabaseTimeout, SUPABASE_REST_TIMEOUT_MS, SUPABASE_STORAGE_TIMEOUT_MS, timedFetch } from '@/lib/timed-fetch';

let server: Server;
let base = '';
beforeAll(async () => {
  // 연결은 받되 답하지 않는 서버 — DB가 멈춘 꼴
  server = createServer(() => undefined);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
});

describe('timedFetch', () => {
  it('답이 없으면 정한 시간에 끊는다', async () => {
    const t0 = Date.now();
    await expect(timedFetch(200)(`${base}/x`)).rejects.toThrow();
    expect(Date.now() - t0).toBeLessThan(2_000);
  });

  it('부른 쪽이 준 signal도 따른다', async () => {
    const outer = new AbortController();
    const p = timedFetch(60_000)(`${base}/x`, { signal: outer.signal });
    setTimeout(() => outer.abort(), 100);
    await expect(p).rejects.toThrow();
  });

  it('Supabase 클라이언트는 던지지 않고 오류로 돌려준다 — 부르는 쪽의 읽기 실패(503) 길을 탄다', async () => {
    const client = createClient(base, 'k', { auth: { persistSession: false }, global: { fetch: timedFetch(200) } });
    const t0 = Date.now();
    const { data, error } = await client.from('users').select('id').limit(1);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(Date.now() - t0).toBeLessThan(2_000);
  });

  it('저장소는 더 길게', () => {
    expect(supabaseTimeout('https://x.supabase.co/rest/v1/users')).toBe(SUPABASE_REST_TIMEOUT_MS);
    expect(supabaseTimeout('https://x.supabase.co/storage/v1/object/documents/a')).toBe(SUPABASE_STORAGE_TIMEOUT_MS);
  });
});

describe('서버의 Supabase 클라이언트·미들웨어가 시간 제한을 쓴다', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) files.push(p);
    }
  };
  walk(join(process.cwd(), 'src'));

  it('createClient(…)마다 global.fetch에 timedFetch — 화면에서 직접 올리는 저장소 클라이언트만 빼고', () => {
    const missing: string[] = [];
    for (const f of files) {
      const rel = relative(process.cwd(), f).replace(/\\/g, '/');
      if (rel === 'src/lib/browser-storage.ts') continue; // 브라우저에서 큰 파일을 서명 주소로 올린다 — 사무실 회선이면 오래 걸려도 서버를 붙잡지 않는다
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/createClient\(/g)) {
        const window = src.slice(m.index, (m.index ?? 0) + 400);
        if (!/global:\s*\{\s*fetch:\s*timedFetch\(/.test(window)) missing.push(rel);
      }
    }
    expect(missing).toEqual([]);
  });

  it('미들웨어의 DB 읽기는 맨 fetch가 아니라 시간 제한을 건 fetch로', () => {
    const src = readFileSync(join(process.cwd(), 'src', 'middleware.ts'), 'utf8');
    expect(src).not.toMatch(/,\s*fetch\)/);
    expect(src).toContain('timedFetch(MIDDLEWARE_DB_TIMEOUT_MS)');
  });
});
