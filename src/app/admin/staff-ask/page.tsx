import StaffAskPanel from '@/components/admin/StaffAskPanel';
import StaffHandoffsPanel from '@/components/admin/StaffHandoffsPanel';

/** 관리자 '직원 바로 묻기'(2026-12-15, 0143) — 그룹웨어 링크로 로그인 없이 묻는 직원 창의 설정·비서·링크 */
export default function AdminStaffAskPage() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-slate-900">직원 바로 묻기</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">직원이 그룹웨어 메뉴의 링크로 로그인 없이 들어와, 여기서 고른 비서에게 묻습니다. 기관 전체 관리자만 설정합니다.</p>
      <StaffAskPanel />
      <StaffHandoffsPanel />
    </div>
  );
}
