// 직원 창 비서 고르기를 잘 보이는 곳으로(2026-12-17, 사용자 요청) — 머리 오른쪽 끝의 작은 목록 대신
// 첫 화면 가운데 카드(설명 포함)와 입력창 바로 위 '묻는 비서' 단추. 비서가 하나면 둘 다 없다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8');

describe('직원 창 비서 고르기', () => {
  it('머리의 작은 목록(select)은 없다', () => {
    expect(src).not.toMatch(/<select[^>]*aria-label="비서 고르기"/);
  });
  it('첫 화면 가운데 카드 — 이름·설명, 고른 것은 표시', () => {
    expect(src).toMatch(/어느 비서에게 물을까요\?/);
    expect(src).toMatch(/role="radiogroup" aria-label="비서 고르기"/);
    expect(src).toMatch(/a\.description && /);
  });
  it('입력창 위 \'묻는 비서\' — 대화 중에도 보이고, 입력창 안내에 비서 이름', () => {
    expect(src).toMatch(/role="radiogroup" aria-label="묻는 비서"/);
    expect(src).toMatch(/\$\{agentName\(agentId\)\}에게 /);
  });
  it('비서가 하나면 고르기를 보이지 않는다', () => {
    expect((src.match(/config\.agents\.length > 1/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});

// 로그인 뒤 화면을 새로 받아 연다(2026-12-17, 운영에서 사용자가 겪음) — router.push는 탭에 남은 '/' 사본(정적 화면은 5분)을 써
// 미들웨어(규정 비서 전용 → 관리자 포털)를 거치지 않을 수 있었다
describe('로그인 뒤 이동', () => {
  const form = readFileSync('src/components/auth/LoginForm.tsx', 'utf8');
  it('window.location.assign으로 — router.push로 옮기지 않는다', () => {
    expect(form).toMatch(/window\.location\.assign\(isAdminLogin \? '\/admin' : '\/'\)/);
    expect(form).not.toMatch(/router\.push\(/);
  });
});

// 공용 /login은 언제나 기본 브랜딩(2026-12-17, 사용자 지적) — 이 브라우저에 남은 로그인의 기관 로고(협회)가 나왔다
describe('공용 로그인 화면의 브랜딩', () => {
  const form = readFileSync('src/components/auth/LoginForm.tsx', 'utf8');
  it('기관 경로(slug)일 때만 기관 브랜딩, 아니면 DEFAULT_BRANDING', () => {
    expect(form).toMatch(/const branding = slug \? orgBranding : DEFAULT_BRANDING;/);
  });
});
