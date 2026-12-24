-- 0145: 직원 바로 묻기 — 근거를 못 찾은 질문을 담당자에게 남기기 (2026-12-24)
--
-- 직원 창은 질문 글을 저장하지 않는다. 답이 문서를 인용하지 못했을 때 직원이 '담당자에게 질문 남기기'를
-- 눌러 남긴 글만 여기에 든다(이름·연락처는 직원이 적었을 때만). 기관 전체 관리자가 보고 처리 표시·지우기, 30일 뒤 삭제.
-- 추가만, 여러 번 적용해도 안전. 코드 배포 전에 적용 — 없으면 남기기·목록만 실패한다(질문·답은 그대로).

CREATE TABLE IF NOT EXISTS public.staff_ask_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL,
  -- 그 질문의 직원 바로 묻기 기록(staff_ask_logs.id) — 답 하나에 한 번만. 기록은 30일 뒤 지워지므로 외래 키를 걸지 않는다
  log_id uuid NOT NULL UNIQUE,
  question text NOT NULL,
  asker_name text,
  asker_contact text,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_ask_handoffs_question CHECK (char_length(question) BETWEEN 1 AND 500),
  CONSTRAINT staff_ask_handoffs_name CHECK (asker_name IS NULL OR char_length(asker_name) BETWEEN 1 AND 40),
  CONSTRAINT staff_ask_handoffs_contact CHECK (asker_contact IS NULL OR char_length(asker_contact) BETWEEN 1 AND 100)
);
CREATE INDEX IF NOT EXISTS staff_ask_handoffs_org_created ON public.staff_ask_handoffs (organization_id, created_at DESC);

ALTER TABLE public.staff_ask_handoffs ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.staff_ask_handoffs FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.staff_ask_handoffs FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_ask_handoffs TO service_role';
  END IF;
END $$;

-- 남기기 — 기관마다 잠그고 한 번에 본다: 이 기관의 실제 답(answered·no_source)이고 p_since 뒤의 기록인가,
-- 이미 남겼는가, 오늘 몇 건인가, 쌓인 것이 몇 건인가. 결과: ok · not_eligible · duplicate · capped · full
CREATE OR REPLACE FUNCTION public.staff_ask_handoff_add(
  p_org uuid, p_log uuid, p_question text, p_name text, p_contact text,
  p_since timestamptz, p_day_start timestamptz, p_daily_cap integer, p_total_cap integer
)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_agent uuid;
  v_found boolean;
  v_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('staff_ask_handoff:' || p_org::text, 0));
  SELECT true, agent_id INTO v_found, v_agent FROM public.staff_ask_logs
    WHERE id = p_log AND organization_id = p_org AND result IN ('answered', 'no_source') AND created_at >= p_since;
  IF v_found IS NOT TRUE THEN
    RETURN 'not_eligible';
  END IF;
  IF EXISTS (SELECT 1 FROM public.staff_ask_handoffs WHERE log_id = p_log) THEN
    RETURN 'duplicate';
  END IF;
  SELECT count(*) INTO v_count FROM public.staff_ask_handoffs WHERE organization_id = p_org AND created_at >= p_day_start;
  IF v_count >= p_daily_cap THEN
    RETURN 'capped';
  END IF;
  SELECT count(*) INTO v_count FROM public.staff_ask_handoffs WHERE organization_id = p_org;
  IF v_count >= p_total_cap THEN
    RETURN 'full';
  END IF;
  INSERT INTO public.staff_ask_handoffs (organization_id, agent_id, log_id, question, asker_name, asker_contact)
    VALUES (p_org, v_agent, p_log, p_question, p_name, p_contact);
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.staff_ask_handoff_add(uuid, uuid, text, text, text, timestamptz, timestamptz, integer, integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.staff_ask_handoff_add(uuid, uuid, text, text, text, timestamptz, timestamptz, integer, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.staff_ask_handoff_add(uuid, uuid, text, text, text, timestamptz, timestamptz, integer, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.staff_ask_handoff_add(uuid, uuid, text, text, text, timestamptz, timestamptz, integer, integer) TO service_role';
  END IF;
END $$;
