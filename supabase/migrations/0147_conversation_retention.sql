-- 0147: 대화 보관 기간 — 기관이 켤 때만 (2026-12-25)
--
-- 공공기관 보안 심사의 흔한 물음("대화를 얼마나 보관하고 언제 지우는가"). 대화를 되돌릴 수 없게 지우므로 기본은 꺼짐이고,
-- 기관 전체 관리자가 기간(90일·180일·1년·2년·3년)을 정해 켠다(src/lib/conversation-retention.ts).
-- 마지막으로 쓴 지 그 기간이 지난 대화를 5분 실행기가 지운다 — 메시지·만든 파일·첨부까지(직원이 직접 지울 때와 같은 범위).
-- - organizations.conversation_retention_days: 켜면 기간(일), 꺼짐이면 NULL
-- - organizations.conversation_retention_since: 켠 때(기간을 줄였으면 줄인 때) — 이때부터 7일은 지우지 않는다
-- 추가만, 여러 번 적용해도 안전. organizations는 0090으로 이미 RLS가 켜져 있다.
-- 코드 배포 전에 적용 — 없으면 설정 화면·직원 안내·지우기만 실패한다(대화는 그대로 된다).

ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS conversation_retention_days integer;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS conversation_retention_since timestamptz;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'organizations_conversation_retention_check') THEN
    ALTER TABLE public.organizations ADD CONSTRAINT organizations_conversation_retention_check
      CHECK (conversation_retention_days IS NULL
             OR (conversation_retention_days IN (90, 180, 365, 730, 1095) AND conversation_retention_since IS NOT NULL));
  END IF;
END $$;

-- 지울 대화 찾기(마지막으로 쓴 때가 오래된 것부터)
CREATE INDEX IF NOT EXISTS conversations_updated_at_idx ON public.conversations (updated_at);
