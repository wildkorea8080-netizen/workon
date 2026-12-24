-- 0146: 직원 바로 묻기 — 기관마다 하루 질문 상한의 최댓값 (2026-12-24)
--
-- 규정 비서 요금은 기관 정액 + 하루 질문 상한(100·200·400회)이다. 하루 상한(staff_ask_settings.daily_cap)은
-- 기관 관리자가 스스로 20,000까지 올릴 수 있어 요금 구간이 지켜지지 않았다. 운영자(슈퍼관리자)가 기관마다
-- 최댓값을 정한다 — NULL이면 제한 없음(예전과 같음). 관리자는 그 안에서만 바꾸고, 질문할 때도 둘 중 작은 값으로 센다.
-- 추가만, 여러 번 적용해도 안전. **코드 배포 전에 반드시 적용** — 직원 창이 질문마다 이 칸을 읽어, 없으면 직원 창이 열리지 않고,
-- 관리자의 직원 바로 묻기 설정과 운영자의 기관 고치기(정지·종료·한도 증량 포함)도 503이 된다.

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS staff_ask_cap_max integer;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'organizations_staff_ask_cap_max') THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_staff_ask_cap_max CHECK (staff_ask_cap_max IS NULL OR staff_ask_cap_max BETWEEN 1 AND 20000);
  END IF;
END $$;

COMMENT ON COLUMN public.organizations.staff_ask_cap_max IS
  '직원 바로 묻기 하루 질문 상한의 최댓값(0146) — 운영자가 요금 구간에 맞춰 정한다. NULL이면 제한 없음';
