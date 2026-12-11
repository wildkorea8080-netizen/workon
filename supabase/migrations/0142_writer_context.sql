-- 0142: 작성자·기관 정보 (2026-12-11, src/lib/writer-context.ts · /api/my/profile · /api/admin/writing-guide)
--
-- AI가 메일·공문 초안을 쓸 때 기관 이름·보내는 사람·연락처를 몰라 '[협회명 확인 필요]'처럼 빈칸으로 남기던 것을 메운다.
-- - users.job_title·phone: 직원이 '내 정보'에서 스스로 적는 직위·연락처(서명용). 비우면 NULL.
-- - organizations.writing_guide: 기관 전체 관리자가 적는 기관 공통 작성 지침(기관명 표기·메일 서명 꼴·호칭 등) — 모든 비서·앱에 붙는다.
-- 추가만, 여러 번 적용해도 안전. 코드 배포 전에 적용 — 새 코드가 대화마다 이 칸을 읽는다(못 읽으면 정보 없이 답하므로 대화는 멈추지 않는다).

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS job_title text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS writing_guide text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_job_title_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_job_title_check CHECK (job_title IS NULL OR char_length(job_title) BETWEEN 1 AND 30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_phone_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_phone_check CHECK (phone IS NULL OR char_length(phone) BETWEEN 1 AND 30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'organizations_writing_guide_check') THEN
    ALTER TABLE public.organizations ADD CONSTRAINT organizations_writing_guide_check CHECK (writing_guide IS NULL OR char_length(writing_guide) BETWEEN 1 AND 2000);
  END IF;
END $$;
