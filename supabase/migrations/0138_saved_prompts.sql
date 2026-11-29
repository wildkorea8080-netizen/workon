-- 0138: 자주 쓰는 문구 (2026-11-29, src/lib/saved-prompts.ts · /api/my/prompts)
--
-- 직원이 자주 치는 지시('음슴체로 바꿔 줘', '보도자료 꼴로 다듬어 줘')를 이름을 붙여 두고 대화 입력창에 바로 넣는다.
-- - 주인만(user_id = 요청자 — 관리자도 남의 문구는 못 본다). 한 사람 50개·이름 1~40자(사람마다 하나)·글 1~4,000자.
-- - 부서 칸이 없다(개인 자료라 부서 삭제 판정 대상이 아니다). 탈퇴 처리가 지운다.
-- 추가만, 여러 번 적용해도 안전, RLS 켜고 정책 없음·공개 키 권한 없음(서비스 키만).
-- 코드 배포 전에 적용 — 없으면 자주 쓰는 문구만 실패한다(대화는 그대로).

CREATE TABLE IF NOT EXISTS public.saved_prompts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title           text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 40),
  body            text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS saved_prompts_user_title_idx ON public.saved_prompts (user_id, title);

ALTER TABLE public.saved_prompts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.saved_prompts FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.saved_prompts FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_prompts TO service_role';
  END IF;
END $$;
