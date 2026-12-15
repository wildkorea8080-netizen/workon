-- 0143: 직원 바로 묻기 링크 (src/lib/staff-ask/ · /staff · /api/staff · /api/admin/staff-ask)
--
-- 직원이 그룹웨어 링크(`/staff#k=열쇠`)로 로그인 없이 들어와 기관 관리자가 고른 공식 비서에게 묻는다(설계 docs/superpowers/specs/2026-12-15-staff-ask-link-design.md).
-- ① staff_ask_settings — 기관마다 한 행(켜짐·사유·열쇠 SHA-256·고른 비서·하루 상한)
-- ② staff_ask_logs — 질문마다 한 줄(기관·비서·결과·토큰만 — 질문·답 글과 인터넷 주소는 남기지 않는다), 30일 보관(5분 실행기가 지움)
-- ③ staff_ask_claim — 기관마다 잠그고 오늘 횟수를 세어 넘으면 마감, 아니면 'answering' 줄을 넣고 id를 돌려준다
-- ④ department_spend_krw — 'staff_ask'도 부서 사용액에서 뺀다(0136의 'public_ask'와 같은 규칙 — 기관 예산에는 그대로 든다)
-- ⑤ organization_chat_tokens — 종량제 월 토큰 한도에 'staff_ask' 토큰도 센다
-- 추가만(새 표·새 함수·함수 다시 정의), 여러 번 적용해도 안전, RLS 켜고 정책 없음·공개 키 권한 없음.
-- 코드 배포 전에 적용 — 새 코드가 이 표를 읽는다(없으면 직원 바로 묻기 화면·API만 실패).

-- ① 설정
CREATE TABLE IF NOT EXISTS public.staff_ask_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  enabled_at timestamptz,
  enabled_reason text,
  key_hash text UNIQUE,
  agent_ids uuid[] NOT NULL DEFAULT '{}',
  daily_cap integer NOT NULL DEFAULT 1000,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_ask_settings_enabled_pair CHECK (NOT enabled OR (enabled_at IS NOT NULL AND enabled_reason IS NOT NULL AND char_length(enabled_reason) BETWEEN 1 AND 300 AND key_hash IS NOT NULL)),
  CONSTRAINT staff_ask_settings_key_hash CHECK (key_hash IS NULL OR key_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT staff_ask_settings_agents CHECK (cardinality(agent_ids) <= 10),
  CONSTRAINT staff_ask_settings_daily_cap CHECK (daily_cap BETWEEN 1 AND 20000)
);

-- ② 기록(글 없음)
CREATE TABLE IF NOT EXISTS public.staff_ask_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL,
  result text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_ask_logs_result CHECK (result IN ('answering', 'answered', 'no_source', 'rejected', 'capped', 'unavailable'))
);
CREATE INDEX IF NOT EXISTS staff_ask_logs_org_created ON public.staff_ask_logs (organization_id, created_at DESC);

ALTER TABLE public.staff_ask_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_ask_logs ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.staff_ask_settings FROM anon';
    EXECUTE 'REVOKE ALL ON public.staff_ask_logs FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.staff_ask_settings FROM authenticated';
    EXECUTE 'REVOKE ALL ON public.staff_ask_logs FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_ask_settings TO service_role';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_ask_logs TO service_role';
  END IF;
END $$;

-- ③ 하루 상한 차지 — 마감은 줄을 넣지 않는다(모델을 부른 시도만 센다)
CREATE OR REPLACE FUNCTION public.staff_ask_claim(p_org uuid, p_agent uuid, p_day_start timestamptz, p_cap integer)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_count integer;
  v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('staff_ask:' || p_org::text, 0));
  SELECT count(*) INTO v_count FROM public.staff_ask_logs
    WHERE organization_id = p_org AND created_at >= p_day_start AND result IN ('answering', 'answered', 'no_source');
  IF v_count >= p_cap THEN
    RETURN jsonb_build_object('status', 'capped');
  END IF;
  INSERT INTO public.staff_ask_logs (organization_id, agent_id, result) VALUES (p_org, p_agent, 'answering') RETURNING id INTO v_id;
  RETURN jsonb_build_object('status', 'ok', 'id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.staff_ask_claim(uuid, uuid, timestamptz, integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.staff_ask_claim(uuid, uuid, timestamptz, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.staff_ask_claim(uuid, uuid, timestamptz, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.staff_ask_claim(uuid, uuid, timestamptz, integer) TO service_role';
  END IF;
END $$;

-- ④ 부서 사용액에서 시민 상담·직원 바로 묻기를 뺀다(0136과 같은 본문 + action 조건)
CREATE OR REPLACE FUNCTION department_spend_krw(
  p_department_id uuid,
  p_from timestamptz,
  p_to   timestamptz
)
RETURNS numeric
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(SUM((details->>'cost_krw')::numeric), 0)
  FROM usage_logs
  WHERE department_id = p_department_id
    AND created_at >= p_from
    AND created_at <= p_to
    AND details ? 'cost_krw'
    AND action NOT IN ('public_ask', 'staff_ask');
$$;

-- ⑤ 기관 월 토큰 합에 직원 바로 묻기도(0136과 같은 본문 + action 'staff_ask')
CREATE OR REPLACE FUNCTION public.organization_chat_tokens(
  p_organization_id uuid,
  p_from timestamptz
)
RETURNS bigint
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(sum(
    COALESCE(CASE WHEN jsonb_typeof(details->'input_tokens') = 'number' THEN (details->>'input_tokens')::numeric END, 0)
    + COALESCE(CASE WHEN jsonb_typeof(details->'output_tokens') = 'number' THEN (details->>'output_tokens')::numeric END, 0)
  ), 0)::bigint
  FROM usage_logs
  WHERE organization_id = p_organization_id
    AND action IN ('chat_message', 'public_ask', 'staff_ask')
    AND created_at >= p_from;
$$;
REVOKE ALL ON FUNCTION public.organization_chat_tokens(uuid, timestamptz) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.organization_chat_tokens(uuid, timestamptz) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.organization_chat_tokens(uuid, timestamptz) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.organization_chat_tokens(uuid, timestamptz) TO service_role';
  END IF;
END $$;
