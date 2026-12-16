-- 0144 — 기관 '규정 비서 전용'(2026-12-16)
--
-- 첫 도입 기관(한국식품산업협회)처럼 직원은 그룹웨어 링크(/staff, 0143)로 규정 비서만 쓰고 관리자만 로그인하는 기관.
-- 켜면 로그인한 관리자가 업무 홈·앱·AI 대화 대신 관리 화면으로 가고, 관리자 메뉴는 규정 비서에 필요한 것만 보인다.
-- 기능은 지우지 않는다(끄면 그대로 돌아온다). 슈퍼관리자만 바꾼다.
-- 추가만, 여러 번 적용해도 안전. 코드 배포 전에 적용한다(관리자 화면 틀·미들웨어가 이 칸을 읽는다 — 없으면 미들웨어는 끈 것으로 보고, 관리자 틀은 기관 이름·로고를 못 읽는다).
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS regulation_only boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.organizations.regulation_only IS
  '규정 비서 전용(0144) — 참이면 로그인한 사람에게 직원 화면 대신 관리 화면(관리자)·링크 안내(직원)를 보이고 관리자 메뉴를 줄인다';
