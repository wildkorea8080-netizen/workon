// tests/batch-0381.test.ts
// 기록 쓰기는 기다린다(2026-12-01) — 운영에서 슈퍼관리자 로그인 실패의 접속 기록이 빈 오류 코드('')로 빠졌다. 로그인 라우트가
// logAccess를 await 없이 불러, 응답을 돌려준 뒤 Vercel 함수가 멈추며 쓰기가 끊긴 것이다. 같은 꼴(대리 접근·기관 등록·시스템 키 변경의
// 운영 기록, 업무 규정 확인의 근거 버림 기록)을 함께 고치고, 다시 들어오지 않게 src 전체를 훑는다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { findUnawaitedLogs } from './helpers/unawaited-logs';

describe('기록 쓰기를 기다리지 않는 곳', () => {
  it('src 어디에도 없다', () => {
    expect(findUnawaitedLogs()).toEqual([]);
  });
  it('슈퍼관리자 로그인의 접속 기록 셋(잠김·실패·성공)은 기다린다', () => {
    const src = readFileSync('src/app/api/super/auth/login/route.ts', 'utf8');
    expect(src.match(/await logAccess\(/g)?.length).toBe(3);
  });
  it('업무 규정 확인의 근거 버림 기록도 기다린다(forEach 안에서 void로 던지지 않음)', () => {
    const src = readFileSync('src/lib/work/workflows/regulations/providers.ts', 'utf8');
    expect(src).not.toMatch(/void logSystem\(/);
    expect(src).toContain('for (const [i, res] of results.entries()) {');
  });
});
