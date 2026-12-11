-- 0141: 그룹웨어 링크 로그인 · 처음 온 직원 자동 등록 (2026-12-11, src/lib/sso-link.ts · 설계 docs/superpowers/specs/2026-12-11-groupware-link-login-design.md)
--
-- - organizations.sso_provision_department_id: 자동 등록의 대기 부서. NULL이면 자동 등록 꺼짐(켜졌는데 부서가 없는 상태를 만들지 않게
--   스위치와 부서를 칸 하나로). 부서를 지우면 NULL(= 꺼짐).
-- - org_sso_links: 기관마다 그룹웨어 링크 로그인 설정 — 켜짐·키(AES로 암호화)·허용 이메일 도메인·그룹웨어 부서 → WORKON 부서 짝 표.
--   OIDC 표(org_sso_providers)는 발급자·클라이언트 ID가 필수라 링크만 쓰는 기관이 행을 가질 수 없어 따로 둔다.
-- - sso_link_uses: 쓴 링크 토큰(jti) — sha256만, 유효 시간이 지나면 지운다(같은 링크 두 번 막기).
-- - users.sso_provisioned_at(자동 등록한 때)·sso_consent_at·sso_consent_version(개인정보 제공 동의한 때·문구 판).
-- 추가만, 여러 번 적용해도 안전, 새 표는 RLS 켜고 정책 없음·공개 키 권한 없음(서비스 키만).
-- 코드 배포 전에 적용 — 새 코드가 users·organizations의 새 칸을 select 한다.

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS sso_provision_department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS sso_provisioned_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS sso_consent_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS sso_consent_version text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_sso_consent_version_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_sso_consent_version_check
      CHECK (sso_consent_version IS NULL OR char_length(sso_consent_version) BETWEEN 1 AND 40);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.org_sso_links (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled         boolean NOT NULL DEFAULT false,
  key_encrypted   text,
  key_created_at  timestamptz,
  email_domains   text[] NOT NULL DEFAULT '{}' CHECK (cardinality(email_domains) <= 10),
  dept_mappings   jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(dept_mappings) = 'array' AND jsonb_array_length(dept_mappings) <= 100),
  updated_by      uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- 켜진 설정은 키가 있어야 한다
  CONSTRAINT org_sso_links_enabled_key_check CHECK (NOT enabled OR key_encrypted IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.sso_link_uses (
  key_hash        text PRIMARY KEY CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  expires_at      timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sso_link_uses_expires_idx ON public.sso_link_uses (expires_at);

ALTER TABLE public.org_sso_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_link_uses ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['org_sso_links', 'sso_link_uses'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
    END IF;
  END LOOP;
END $$;
