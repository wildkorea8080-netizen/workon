-- 0148: 2단계 인증(인증 앱 OTP) — 직원이 각자 켠다 (2026-12-25)
--
-- 비밀번호가 맞은 뒤 휴대폰 인증 앱의 6자리 숫자(TOTP, RFC 6238)를 한 번 더 묻는다(src/lib/totp.ts·otp-gate.ts).
-- - users.totp_secret: 인증 키 — API 키와 같은 방식으로 암호화한 글(src/lib/crypto.ts). 등록을 시작했지만 아직 켜지 않은 키도 여기 둔다
-- - users.totp_enabled_at: 켠 때. NULL이면 로그인에서 묻지 않는다
-- - users.totp_last_step: 마지막으로 받은 숫자의 시간 칸(30초 단위) — 같은 숫자를 두 번 받지 않는다
-- 추가만, 여러 번 적용해도 안전. users는 0090으로 이미 RLS가 켜져 있고 공개 키 권한이 없다.
-- 코드 배포 전에 반드시 적용 — 새 로그인이 이 칸들을 읽어, 없으면 로그인이 '지금 확인하지 못했습니다'로 막힌다.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS totp_enabled_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS totp_last_step bigint;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_totp_enabled_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_totp_enabled_check
      CHECK (totp_enabled_at IS NULL OR totp_secret IS NOT NULL);
  END IF;
END $$;
