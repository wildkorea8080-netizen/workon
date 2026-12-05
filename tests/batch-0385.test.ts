// tests/batch-0385.test.ts
// 서버 함수 지역(2026-12-04, 운영 업무 작업 화면 점검에서 찾음) — 운영 DB(Supabase)는 서울(ap-northeast-2)인데 Vercel 함수가
// 기본 지역인 미국 동부(iad1)에서 돌아, DB를 한 번 읽을 때마다 태평양을 오갔다. 작업 상세 한 번에 차례로 읽는 쿼리가 여럿이라
// 열 때마다 4~5초(목록 1.5초)였다. 함수를 DB와 같은 서울(icn1)에 둔다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { regions?: string[] };

describe('서버 함수 지역', () => {
  it('DB와 같은 서울(icn1) 한 곳', () => {
    expect(vercel.regions).toEqual(['icn1']);
  });
});
