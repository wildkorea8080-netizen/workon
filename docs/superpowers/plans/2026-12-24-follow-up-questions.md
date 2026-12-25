# 답변 뒤 추가 질문 제안 Implementation Plan

**Goal:** 직원 창은 근거로 답한 뒤 이어 물을 질문을 자동으로, 대화 화면은 단추를 눌렀을 때 보여 준다.

**Spec:** `docs/superpowers/specs/2026-12-24-follow-up-questions-design.md` (함수 이름·상수·거절 코드·시험 목록이 거기 있다)

**실행:** 이 세션에서(사용자 결정 — A1과 같은 방식). 작업마다 시험 먼저.

| # | 작업 | 파일 | 시험 |
|---|---|---|---|
| 1 | 핵심 함수 | `src/lib/follow-ups.ts` | `tests/batch-0469.test.ts` |
| 2 | 직원 창 자동 | `src/lib/staff-ask/service.ts`·`deps.ts`, `src/components/staff-ask/StaffAskChat.tsx`, `src/components/chat/FollowUpChips.tsx` | `tests/batch-0470.test.ts` |
| 3 | 대화 화면 단추 | `src/app/api/messages/[id]/follow-ups/route.ts`, `src/lib/follow-up-message.ts`, `src/lib/api-route-ids.ts`, `src/components/chat/ChatInterface.tsx`, 사용 기록 이름표 세 곳 | `tests/batch-0471.test.ts` |
| 4 | 전체 시험·타입 검사·CLAUDE.md·새 검토자 검토 | | |

**Global Constraints**
- 답을 만드는 기존 흐름을 바꾸지 않는다. 제안 실패가 답의 실패로 보이지 않는다.
- 모델 호출은 `src/lib/llm`의 `complete`로만, 사용 기록은 `writeUsageLog`·기존 `logUsage`로, 한도는 먼저 본다.
- 화면 조작은 `useInFlight`·`requestJson`·`actionErrorText`. 관리자·업무 틀 색은 `ws-*`.
- 커밋은 로컬에만.
