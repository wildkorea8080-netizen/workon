-- 0140: 내 답변 지침 (2026-12-01, src/lib/chat-instructions.ts · /api/my/instructions)
--
-- 직원이 소속·직급·바라는 문체·형식('저는 ○○시청 회계과 주무관입니다. 답은 개조식으로')을 한 번 적어 두면
-- 대화 화면에서 보내는 모든 질문의 시스템 프롬프트 끝에 붙는다(입력형 앱 실행·기관 API·예약에는 붙지 않는다).
-- - 한 사람 한 행(user_id가 열쇠). 주인만 — 관리자도 남의 지침은 못 본다. 글 1~1,500자.
-- - 부서 칸이 없다(개인 자료라 부서 삭제 판정 대상이 아니다). 탈퇴 처리가 지운다.
-- 추가만, 여러 번 적용해도 안전, RLS 켜고 정책 없음·공개 키 권한 없음(서비스 키만).
-- 코드 배포 전에 적용 — 없으면 지침 화면만 실패하고 대화는 지침 없이 그대로 돈다.

CREATE TABLE IF NOT EXISTS public.user_chat_instructions (
  user_id    uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1500),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_chat_instructions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.user_chat_instructions FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.user_chat_instructions FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_chat_instructions TO service_role';
  END IF;
END $$;
