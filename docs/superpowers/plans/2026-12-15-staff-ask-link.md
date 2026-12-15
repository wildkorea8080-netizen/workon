# 직원 바로 묻기 링크 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 그룹웨어 링크(`/staff#k=열쇠`)로 로그인 없이 들어온 직원이, 기관 관리자가 고른 공식 비서에게 묻고, 대화 화면과 같은 근거 보기(`[n]`·근거 창·원본 열기·원문에서 보기)로 답을 확인한다. 대화는 그 브라우저에만 남는다.

**Architecture:** 시민 상담 창(0136, `src/lib/public-ask/`)의 답 생성 길을 함께 쓰게 뽑고, 새 `src/lib/staff-ask/`가 열쇠·비서 목록·기관 하루 상한·IP를 본다. 기록 표는 글 없이 세기만(0143). 화면은 새 컴포넌트에 대화 화면의 `SourcePanel`·`linkCitations`를 끼운다.

**Tech Stack:** Next.js 14 App Router, Supabase(서비스 키), Vitest, 기존 NODA 찾기(`prepareLikeChat`)·`streamChat`.

**Spec:** `docs/superpowers/specs/2026-12-15-staff-ask-link-design.md`

## Global Constraints

- 질문 2,000자 · 답 출력 상한 2,400토큰 · 고를 수 있는 비서 10개 · 기관 하루 상한 기본 1,000(1~20,000) · 기록 30일.
- 열쇠: 32바이트 난수 base64url(43자), DB에는 SHA-256만. 주소 `#k=`로 받고 요청 머리글 `X-Staff-Key`로 보낸다. 서버 경로·쿼리에 열쇠를 싣지 않는다.
- 서버에 질문·답 글과 인터넷 주소를 남기지 않는다(`staff_ask_logs`는 기관·비서·시각·결과·토큰만).
- 고를 수 있는 비서: 이 기관 · `tier='official'` · `visibility='organization'` · `is_active` · `is_published` · `deleted_at IS NULL` · `agent_type='chat'` · `app_definition IS NULL` · 능력에 `doc_search`. 질문·원본 요청마다 다시 본다.
- 확인 못 하면 닫힘(설정·비서·IP·필터·예산을 못 읽으면 503, 묻지 않음).
- 사용 기록 활동 `staff_ask`: 기관 예산·월 토큰에 들고 부서 사용액에서 뺀다.
- 브라우저 저장: 대화 50개 · 대화당 질문 30개 · 30일. 화면 아래 '대화는 이 PC 브라우저에만 저장됩니다 — 여럿이 쓰는 PC면 다 쓴 뒤 지워 주세요.'
- 시민 상담 창의 동작·응답 꼴은 바꾸지 않는다(기존 시험 그대로 통과). 커밋은 사용자 허락 뒤(CLAUDE.md) — 아래 '커밋' 단계는 허락이 있을 때만.

## Review Focus

1. **열쇠를 바꾼 뒤 옛 링크로 원본을 여는 요청** — 404여야 한다(질문뿐 아니라 원본·원문 길도). Task 3 시험.
2. **목록에서 뺀 비서의 문서 id로 원본 요청** — 404. 공통 자료실 문서는 다른 기관 유형이면 404. Task 3 시험.
3. **기관에 접속 허용 IP가 있고 바깥 IP에서 온 요청** — 질문·설정·원본 모두 403, IP 목록을 못 읽으면 503. Task 3 시험.
4. **localStorage가 가득 차거나 막힌 브라우저** — 대화는 화면에서 계속 쓰이고 저장 실패를 한 번 알린다. Task 5 시험(`saveHistory`가 던지지 않고 `false`).
5. **'기관 규정 안내 비서'가 없는 기관에서 처음 켜기** — 켜지 않고 안내(409). Task 4 시험.

---

### Task 1: 0143 마이그레이션 + 잎 파일

**Files:**
- Create: `supabase/migrations/0143_staff_ask.sql`
- Create: `src/lib/staff-ask/spec.ts` (아무것도 가져오지 않는 잎 파일 — 화면·라우트 공용)
- Test: `tests/batch-0446.test.ts`

**Interfaces:**
- Produces (spec.ts):
  - `STAFF_ASK_QUESTION_MAX = 2000`, `STAFF_ASK_ANSWER_MAX_TOKENS = 2400`, `STAFF_ASK_AGENTS_MAX = 10`, `STAFF_ASK_DAILY_CAP = { min: 1, max: 20000, default: 1000 }`, `STAFF_ASK_LOG_DAYS = 30`, `STAFF_KEY_HEADER = 'x-staff-key'`, `STAFF_ASK_DEFAULT_AGENT_NAME = '기관 규정 안내 비서'`.
  - `STAFF_ASK_MESSAGES` — `badQuestion`, `badKey`('링크가 맞지 않거나 바뀌었습니다. 그룹웨어 메뉴의 링크로 다시 들어와 주세요.'), `closed`, `ipBlocked`, `budget`, `capped`, `rejected`, `unavailable`, `noAgent`.
  - `isStaffKey(v: unknown): v is string` — `/^[A-Za-z0-9_-]{43}$/`.
  - `staffAskGuide(orgName: string): string` — 기관 직원의 업무 질문, 참고 자료에 있는 것만, 조문·쪽 밝히기, 없으면 찾지 못했다고, 근거 문장 끝 `[n]`(대화 인용 규칙과 같은 꼴).
  - `type StaffAgentRow = { id; organization_id; tier; visibility; is_active; is_published; deleted_at; agent_type; app_definition; capabilities }` 와 `isStaffAgentChoice(a: StaffAgentRow | null, orgId: string): boolean`.
  - `parseStaffSettings(raw: Record<string, unknown>): { ok: true; value: { enabled: boolean; reason: string | null; agentIds: string[]; dailyCap: number } } | { ok: false; message: string }`.
- Produces (DB): 표 `staff_ask_settings(organization_id pk, enabled, enabled_at, enabled_reason, key_hash text unique null, agent_ids uuid[] default '{}', daily_cap int default 1000, updated_at)` + CHECK(켜면 사유·열쇠, agent_ids ≤10, daily_cap 1~20000, key_hash `^[0-9a-f]{64}$`); 표 `staff_ask_logs(id, organization_id, agent_id, result, input_tokens, output_tokens, created_at)` result ∈ `answering|answered|no_source|rejected|capped|unavailable`; 함수 `staff_ask_claim(p_org uuid, p_agent uuid, p_day_start timestamptz, p_cap int) → jsonb {status:'ok'|'capped', id?}`(0136 `public_ask_claim`과 같은 잠금 꼴); `department_spend_krw`는 `action NOT IN ('public_ask','staff_ask')`, `organization_chat_tokens`는 `action IN ('chat_message','public_ask','staff_ask')`(0136 본문 그대로 복사). RLS 켜고 정책 없음, anon·authenticated 권한 없음, 함수는 service_role만.

- [ ] **Step 1: 실패하는 시험** — `tests/batch-0446.test.ts`:
  - `isStaffKey`: 43자 base64url 참, 42자·`+`·공백 거짓.
  - `isStaffAgentChoice`: 위 조건 하나씩 뒤집으면 거짓(다른 기관·`department` tier·`visibility='department'`·꺼짐·미노출·지움·`link`·`app_definition` 있음·`capabilities`에 `doc_search` 없음).
  - `parseStaffSettings`: 켤 때 사유 없으면 실패, `agentIds` 11개 실패, uuid 아닌 id 실패, 겹친 id는 하나로, `dailyCap` 0·20001 실패, 기본 1000.
  - 마이그레이션 글: `staff_ask_claim`·`pg_advisory_xact_lock`·`ENABLE ROW LEVEL SECURITY` 둘·`'staff_ask'`가 두 함수에 들어 있음.
  - 시험 DB가 있으면(`WORK_TEST_DATABASE_URL`) 0143을 적용하고 `staff_ask_claim`을 상한 2로 세 번 불러 `ok, ok, capped`.
- [ ] **Step 2:** `npx vitest run tests/batch-0446.test.ts` → 실패(모듈 없음).
- [ ] **Step 3:** spec.ts·0143 작성.
- [ ] **Step 4:** `npm run work:testdb -- start` · `reset` 뒤 같은 시험 → 통과.
- [ ] **Step 5: 커밋**(허락이 있을 때) `feat: 직원 바로 묻기 0143·규칙`.

### Task 2: 답 생성 길 함께 쓰기 + 직원 질문 처리

**Files:**
- Create: `src/lib/answer-stream.ts` (시민 `answer()`에서 뽑음)
- Modify: `src/lib/public-ask/service.ts` (뽑은 함수를 부르게 — 이벤트·기록 그대로)
- Create: `src/lib/staff-ask/service.ts`, `src/lib/staff-ask/deps.ts`
- Test: `tests/batch-0447.test.ts`

**Interfaces:**
- Produces:
  - `answer-stream.ts`: `streamGroundedAnswer(run: { system: string; question: string; model: string; maxTokens: number; cutNotice: string; stream: (req: LlmRequest) => AsyncGenerator<LlmStreamEvent>; now: () => number }): AsyncGenerator<{ type: 'delta'; text: string } | { type: 'end'; text: string; usage: LlmUsage | null; cut: boolean } | { type: 'fail'; text: string }>` — 답 모으기·끊김 알림까지만. 숫자 확인·요일·기록은 부르는 쪽.
  - `staff-ask/service.ts`:
    - `type StaffAskDeps`(시민 `PublicAskDeps`와 같은 결 — `loadSettingsByKeyHash(hash)`, `loadOrg(id)`(이름·상태·로고·테마·유형·allowed_ips), `loadAgents(ids)`, `orgBudgetExhausted`, `claim(orgId, agentId, dayStart, cap)`, `passesFilter`, `prepare`, `resolveModel`, `stream`, `finishLog`, `logUsage`, `now`).
    - `resolveStaffAccess(key: unknown, ip: string | null, deps): Promise<{ ok: true; org; settings; agents: StaffAgentRow[] } | StaffRejection>` — 열쇠 꼴·해시로 설정 찾기(없음 401 `badKey`) → 꺼짐·기관 정지/종료 403 `closed` → `allowed_ips`가 비지 않았고 `isIpAllowed(ip, list)`가 거짓이면 403 `ipBlocked` → 고른 비서 중 `isStaffAgentChoice`인 것만(하나도 없으면 503 `noAgent`).
    - `loadStaffConfig(access)` → `{ orgName, logoUrl, themeColor, agents: { id: string; name: string; description: string | null }[] }`.
    - `askStaff(input: { key: unknown; ip: string | null; agentId: unknown; question: unknown; previousQuestion?: unknown }, deps): Promise<StaffRejection | { ok: true; events: AsyncGenerator<StaffAskEvent> }>`.
    - `type StaffAskEvent = { type: 'delta'; text } | { type: 'done'; found: boolean; chunks: StaffChunk[]; unverified: string[]; weekdayNote: string | null } | { type: 'error'; message }`.
    - `type StaffChunk = Pick<RetrievedChunk, 'documentId' | 'documentTitle' | 'n' | 'text' | 'page' | 'cellRange' | 'section' | 'scope' | 'editionYear' | 'chunkIndex'> & { similarity: 0 }` — 유사도 값은 내보내지 않는다.
  - 순서: 질문 검사(400) → `resolveStaffAccess` → `agentId`가 고른 목록 밖이면 404 → 예산 429 → claim(capped 429) → 필터(400, 기록 `rejected`) → `prepare`(null이면 503) → `streamGroundedAnswer`(system = `buildSystemPrompt(agent.system_prompt, [prepared.systemAddendum, staffAskGuide(org.name), todayAddendum()])`) → 숫자 확인·요일(시민과 같음) → `logUsage`(action `staff_ask`) → `finishLog`.

- [ ] **Step 1: 실패하는 시험** — 가짜 deps로:
  - 열쇠 꼴 틀림·해시 없음 → 401, 꺼짐 → 403 `closed`, IP 밖 → 403 `ipBlocked`, IP 목록 못 읽음(던짐) → 던짐(라우트가 503).
  - 목록 밖 `agentId` → 404, 지운 비서는 목록에서 빠짐.
  - 정상 질문: `done.chunks`에 `n`·`text`·`page`가 있고 `similarity`는 0, `logUsage`의 활동이 `staff_ask`, `finishLog`에 질문·답 글이 없음.
  - 시민 창: 기존 `tests/batch-034*`·`batch-0444` 그대로 통과(답 꼴 바뀌지 않음).
- [ ] **Step 2:** 실패 확인.
- [ ] **Step 3:** 구현. `deps.ts`의 `logUsage`는 `writeUsageLog({ action: 'staff_ask', userId: null, … })`.
- [ ] **Step 4:** `npx vitest run tests/batch-0447.test.ts tests/batch-0344.test.ts tests/batch-0345.test.ts tests/batch-0346.test.ts tests/batch-0444.test.ts` 통과.
- [ ] **Step 5: 커밋**(허락이 있을 때).

### Task 3: 직원 창 API·원본/원문 길·미들웨어

**Files:**
- Create: `src/app/api/staff/route.ts` (GET 설정, POST 질문 SSE — `publicAskSse`처럼 끊겨도 끝까지 읽음: `src/lib/public-ask/sse.ts`를 이벤트 꼴 제네릭으로 넓히거나 같은 꼴로)
- Create: `src/app/api/staff/documents/[id]/original/route.ts` (GET `?page=&common=1` → JSON `{ ok: true, data: { url } }`)
- Create: `src/app/api/staff/documents/[id]/text/route.ts` (GET `?common=1` → 대화의 `…/text`와 같은 응답 꼴)
- Create: `src/lib/staff-ask/documents.ts` — `findStaffDocument(access, id: string, common: boolean): Promise<{ storage_path; file_name; file_type } | null>`(비서 문서: `agent_id`가 `access.agents`에 있고 `noda_status` ∉ `deleting`, 지운 것 아님 / 공통: `org_type`이 기관 유형과 같음 — 기존 `findCommonOriginal` 재사용)
- Modify: `src/middleware.ts` (`/api/ask`처럼 `/api/staff`·`/staff`는 로그인·IP·세션 검사 없이 통과, `/staff` 화면 응답에 `Referrer-Policy: no-referrer`)
- Modify: `src/lib/api-route-ids.ts`(세 라우트), `tests/route-auth.test.ts`(공개 이유 세 줄)
- Modify: 활동 이름표 `'staff_ask': '직원 바로 묻기(AI)'` — `src/app/api/admin/audit-logs/route.ts`, `src/components/admin/StatsDashboard.tsx`, `src/lib/usage-summary.ts`; `src/lib/org-chat-tokens.ts` 활동 목록에 `staff_ask`
- Create: `src/lib/staff-ask/purge.ts` `purgeStaffAskLogs(now)` + `src/app/api/cron/app-schedules/route.ts`에 시민 것과 나란히
- Test: `tests/batch-0448.test.ts`

**Interfaces:**
- Consumes: Task 2 `resolveStaffAccess`·`askStaff`·`loadStaffConfig`; 기존 `signOriginal`·`readOriginalText`·`originalUrl`·`parsePage`(`src/lib/source-original.ts`), `requestIp`.
- 모든 라우트는 열쇠를 `request.headers.get(STAFF_KEY_HEADER)`로만 읽는다.

- [ ] **Step 1: 실패하는 시험**(라우트 함수를 가짜 deps·supabase로 직접 부름):
  - Review Focus 1·2·3: 바꾼 열쇠 → 원본 404(질문은 401), 목록에서 뺀 비서의 문서 → 404, 다른 유형 공통 문서 → 404, IP 밖 → 403, IP 목록 못 읽음 → 503.
  - 원본 응답에 서명 주소만(저장소 경로 없음), PDF+page면 `#page=N`.
  - 라우트 글에 `searchParams.get('k')`·경로 열쇠가 없음(정적 검사).
  - 미들웨어: `/api/staff`는 로그인 없이 통과, `/staff` 응답에 `Referrer-Policy: no-referrer`(실제 미들웨어를 돌리는 `tests/batch-0418.test.ts` 꼴).
  - `organization_chat_tokens` JS 셈에 `staff_ask` 포함.
- [ ] **Step 2~4:** 실패 확인 → 구현 → `npx vitest run tests/batch-0448.test.ts tests/route-auth.test.ts tests/batch-0270.test.ts` 통과.
- [ ] **Step 5: 커밋**(허락이 있을 때).

### Task 4: 관리자 설정 화면

**Files:**
- Create: `src/app/api/admin/staff-ask/route.ts` (GET 설정·고를 수 있는 비서 목록·오늘 질문 수·열쇠 있음 여부, PUT 저장)
- Create: `src/app/api/admin/staff-ask/key/route.ts` (POST 새 열쇠 → `{ link }` 한 번만)
- Create: `src/app/admin/staff-ask/page.tsx`, `src/components/admin/StaffAskPanel.tsx`
- Modify: `src/components/admin/AdminNav.tsx` (`/admin/staff-ask` '직원 바로 묻기' — '시민 상담' 위)
- Modify: `src/lib/security-log.ts`·`src/lib/security-event-text.ts` (`staff_ask_changed`·`staff_ask_key_issued` 이름표)
- Test: `tests/batch-0449.test.ts`

**Interfaces:**
- 권한: 보기·바꾸기 모두 `isAdminSession` + `actorScopeOr503` + `managesWholeOrganization`(시민 상담 설정과 같은 판정), 대리 접근 중 PUT·POST 403.
- GET `data`: `{ enabled, reason, dailyCap, agentIds, hasKey, todayCount, choices: { id, name, chosen: boolean }[] }` — `choices`는 `isStaffAgentChoice`인 비서만.
- PUT: `parseStaffSettings` → 켤 때 열쇠가 없으면 409('먼저 링크를 만들어 주세요'), 고른 비서가 모두 `choices` 안. **설정 행이 없을 때 첫 저장/첫 열쇠 만들기**는 `agentIds`를 이름이 `STAFF_ASK_DEFAULT_AGENT_NAME`인 고를 수 있는 비서 하나로 채운다 — 없으면 켜지 못하게 409(Review Focus 5: '기관 규정 안내 비서를 먼저 기본 비서·앱 세트에서 깔아 주세요').
- POST key: 새 열쇠 → 해시 저장(upsert), 응답 `link = ${APP_URL}/staff#k=${key}`, 보안 로그 high `staff_ask_key_issued`(열쇠 없이). 켜고 끄기는 `staff_ask_changed` high.
- 화면: 켜기/끄기(사유), 비서 체크 목록, 하루 상한, '링크 만들기/새로 만들기'(두 번 눌러 확인 — 옛 링크가 끊긴다는 안내, 만든 링크는 복사 단추와 함께 한 번만), '이 창에서는 비서의 문서만으로 답합니다', 접속 허용 IP 안내 한 줄, 못 읽음은 `fetchOkJson`·`emptyListText`로 '없음'과 가름.

- [ ] **Step 1: 실패하는 시험** — 하위 부서 관리자 403, 대리 접근 PUT 403, 켤 때 열쇠 없음 409, 첫 설정이 규정 비서 하나로 채워짐, 규정 비서 없는 기관에서 켜기 409, 목록 밖 비서 400, 새 열쇠 응답의 링크가 `/staff#k=`로 시작하고 DB에는 해시만.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과.
- [ ] **Step 5: 커밋**(허락이 있을 때).

### Task 5: 직원 창 화면 + 브라우저 대화 저장

**Files:**
- Create: `src/lib/staff-ask/history.ts` (순수 — 저장소를 인자로 받음)
- Create: `src/app/staff/page.tsx`, `src/components/staff-ask/StaffAskChat.tsx`
- Modify: `src/components/chat/SourcePanel.tsx`, `src/components/chat/SourceTextViewer.tsx` — 선택 prop `docAccess?: StaffDocAccess`(없으면 지금 그대로)
- Test: `tests/batch-0450.test.ts`

**Interfaces:**
- `history.ts`:
  - `type StaffTurn = { question: string; answer: string; agentId: string; chunks: StaffChunk[]; unverified: string[]; weekdayNote: string | null; at: number; failed?: boolean }`, `type StaffConversation = { id: string; title: string; agentId: string; turns: StaffTurn[]; updatedAt: number }`.
  - `historyKey(keyHashPrefix: string): string` → `workon-staff:${keyHashPrefix}`(열쇠 SHA-256 앞 12자 — 화면이 `crypto.subtle`로 셈).
  - `loadHistory(store: Pick<Storage,'getItem'>, key, now): StaffConversation[]` — 깨진 값은 빈 목록, 30일 지난 것 버림.
  - `saveHistory(store: Pick<Storage,'setItem'>, key, list, now): boolean` — 최근 50개·대화당 30개로 자르고, 던지면 `false`.
  - `upsertTurn(list, conversationId: string | null, turn, now): { list; id }` — 제목은 첫 질문 앞 40자.
- `StaffDocAccess = { openOriginal(c: RetrievedChunk): void; textRequest(c: RetrievedChunk): { href: string; init: RequestInit } | null }` — 직원 창은 `fetch('/api/staff/documents/{id}/original?…', { headers: { 'x-staff-key': key } })`로 주소를 받아 `window.open`(누르는 순간 빈 창을 먼저 열고 주소를 넣어 팝업 차단을 피함). 대화 화면은 prop을 넘기지 않는다.
- 화면: 주소 조각에서 `k`를 읽고 바로 `history.replaceState`로 조각을 지운 뒤 `sessionStorage`에 둔다(새로 고쳐도 됨); 열쇠가 없으면 `badKey`. 비서가 둘 이상이면 위에 고르기. 답은 `ReactMarkdown` + `linkCitations(answer, 받은 번호)`, 답 아래 근거 칩(`sourceTitleLabel`·`sourceLocationLabel`), 숫자/요일 안내, 답변 복사(`copyAnswer(answerCopyMarkdown(…))`), 마지막 답 아래 '다시 받기'·'질문 고쳐 묻기', 왼쪽 '지난 대화'(새 대화·지우기·전부 지우기), 저장 실패 한 번 알림, 아래 공용 PC 안내 문구. Enter는 `isImeComposing` 먼저.

- [ ] **Step 1: 실패하는 시험** — `loadHistory`(깨진 JSON·31일 지난 것), `saveHistory`(51번째 대화 잘림·31번째 질문 잘림·`setItem`이 던지면 `false` — Review Focus 4), `upsertTurn` 제목 40자, `SourcePanel`이 `docAccess` 없으면 기존 `sourceOriginalHref` 주소를 그대로 쓰는지(정적 검사), 직원 화면 글에 공용 PC 안내 문구가 있음.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과. 그다음 로컬 개발 서버(운영 DB — 파괴 단추 누르지 않음)로 `/staff#k=틀린값`이 안내를 보이는지만 확인.
- [ ] **Step 5: 커밋**(허락이 있을 때).

### Task 6: 문서·전체 확인

**Files:**
- Modify: `CLAUDE.md`(마이그레이션 표에 0143 한 줄, 공개 API 표에 `/api/staff/*`), `docs/benchmarks/allganize/` 아래 `STAFF_ASK.md`(관리자 쓰는 법: 링크 만들기 → 그룹웨어 메뉴에 붙이기, 비서 추가, 링크 새로 만들기)

- [ ] **Step 1:** `npx tsc --noEmit --incremental false` → 오류 0.
- [ ] **Step 2:** `NODE_OPTIONS=--max-old-space-size=4096 npx vitest run` → 실패 0.
- [ ] **Step 3:** 문서 고치기, 커밋(허락이 있을 때). 운영 반영은 '운영반영' 지시 때 — 0143을 코드보다 먼저.
