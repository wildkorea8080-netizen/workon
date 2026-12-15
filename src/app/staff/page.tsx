import type { Metadata } from 'next';
import StaffAskChat from '@/components/staff-ask/StaffAskChat';

export const metadata: Metadata = { title: '직원 바로 묻기', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/**
 * 직원 바로 묻기(2026-12-15, 0143) — 그룹웨어 메뉴의 링크(`/staff#k=열쇠`)로 로그인 없이 연다.
 * 열쇠는 주소 조각에 있어 서버로 오지 않는다 — 화면이 읽어 머리글로 보낸다(자격은 API가 본다)
 */
export default function StaffAskPage() {
  return <StaffAskChat />;
}
