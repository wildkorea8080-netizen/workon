-- 0139: 대화 고정 (src/lib/conversation-pin.ts · PUT /api/conversations/[id] { pinned })
--
-- 직원이 자주 다시 여는 대화(쓰는 중인 보고서·이어 묻는 규정 대화)는 새 대화가 쌓이면 목록에서 밀려 찾기로 다시 찾아야 했다.
-- 고정한 때를 이 칸에 적고, 대화 목록은 고정한 대화를 먼저(고정한 순) 보인다. NULL = 고정 안 함. 한 사람 10개(앱이 센다).
-- 추가만, 여러 번 적용해도 안전. 코드 배포 전에 적용 — 새 코드의 대화 목록이 이 칸을 select·order 한다(없으면 목록이 실패한다).

ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS pinned_at timestamptz;

CREATE INDEX IF NOT EXISTS conversations_user_pinned_idx
  ON public.conversations (user_id, pinned_at)
  WHERE pinned_at IS NOT NULL;
