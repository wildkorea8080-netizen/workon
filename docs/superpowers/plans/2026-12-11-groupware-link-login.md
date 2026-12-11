# 그룹웨어 링크 로그인 · 자동 등록 — 구현 계획

> 실행: 이 세션에서 직접(native). 사용자가 "구현해줘"(2026-12-11).

**목표**: 그룹웨어가 서명한 링크로 직원이 비밀번호 없이 들어오고, 처음이면 동의를 받은 뒤 계정을 만든다. OIDC에도 같은 자동 등록을 붙인다.

**구조**: 순수 규칙(토큰 풀기·부서 결정·도메인)은 잎 파일 `sso-link-spec.ts`, 흐름은 `sso-link.ts`(DB는 `io` 주입 — `org-sso.ts`와 같은 꼴), 라우트는 얇게.

**설계**: [docs/superpowers/specs/2026-12-11-groupware-link-login-design.md](../specs/2026-12-11-groupware-link-login-design.md) — 6·7·8·8-2절이 기준.

## 지킬 것(설계에서 그대로)

- 토큰: `0x01 ‖ IV12 ‖ 암호문 ‖ 태그16`, base64url, AES-256-GCM, AAD = slug UTF-8.
  - 평문 칸: `sub`(1~100), `email`(254, 이메일 꼴), `name`(1~50), `dept`(0~100), `iat`(초), `jti`(`[A-Za-z0-9_-]{16,64}`).
  - 유효 시간: `iat`가 180초 넘게 지났거나 60초 넘게 앞서면 거절. `jti`는 기관마다 한 번만.
- 링크로는 일반 직원만 들어온다. 관리자면 `link_admin`.
- 자동 등록:
  - 대기 부서(`organizations.sso_provision_department_id`)가 있고, 허용 도메인이 있을 때만 한다.
  - 부서 = 짝 표에 맞으면 그 부서, 아니면 대기 부서.
  - 인원 상한·다른 기관 이메일을 확인한다.
  - **동의 전에는 아무것도 저장하지 않는다.**
- 동의: 링크로 처음 들어온 누구나 한 번 받는다(`users.sso_consent_version`이 지금 판이 아니면). OIDC는 새로 만들 때만.
- sub와 이메일이 다른 사람을 가리키면 거절(`link_mismatch`). sub가 탈퇴 직원에 묶였으면 묶음을 지운다.
- 세션: 링크 12시간, OIDC 30일 그대로.
- 기록에 토큰·사번·이메일 원문을 남기지 않는다. 기록 함수는 `await`로 부른다.
- 자동 등록 계정은 메일 비밀번호 찾기를 막는다.

## 미리 짚을 것(시험으로 박음)

1. 동의 화면에서 머무는 사이 인원 상한이 찼으면 → 동의를 눌러도 만들지 않는다(다시 확인).
2. 같은 링크 두 번 → 두 번째는 `link_used`.
3. 다른 기관 slug 주소로 보낸 토큰 → AAD가 달라 풀리지 않는다.
4. 대기 부서를 지워 NULL이 됨 → 자동 등록 꺼짐(`sso_no_account`).
5. 짝 표의 부서가 다른 기관 것이 됨 → 대기 부서로 넣는다(짐작 안 함).

---

### Task 1 — 마이그레이션 0141 + 잎 파일 `src/lib/sso-link-spec.ts`

- 0141: 아래를 만든다. 모두 추가만, IF NOT EXISTS. 새 표는 RLS 켜고 공개 키 권한을 거둔다.
  - `organizations.sso_provision_department_id`
  - `org_sso_links`: `organization_id` PK, `enabled`, `key_encrypted`, `key_created_at`, `email_domains text[]`, `dept_mappings jsonb`, `updated_by`, `updated_at`. CHECK `NOT enabled OR key_encrypted IS NOT NULL`, 도메인 10개.
  - `sso_link_uses`: `key_hash` PK, `organization_id`, `expires_at`.
  - `users.sso_provisioned_at`·`sso_consent_at`·`sso_consent_version`
- spec(아무것도 import 안 함 — `node:crypto`만):
  - `openLinkToken(token, key, slug, nowS) → { ok: true; claims: LinkClaims } | { ok: false; reason: 'format' | 'version' | 'decrypt' | 'claims' | 'expired' | 'future' }`
  - `sealLinkToken(claims, key, slug, iv?)` — 시험·예제용
  - `jtiKey(orgId, jti)` — sha256 hex
  - `linkDepartment(dept, mappings)` — 맞는 짝 또는 null, `cleanGroupValue` 규칙
  - `emailDomainAllowed(email, domains)`
  - `LINK_SESSION_MAX_AGE_S = 43200`, `LINK_CONSENT_VERSION = '2026-12-11'`, `LINK_CONSENT_ITEMS`
- `org-sso-spec.ts`의 `SsoErrorCode`·문구에 더함:
  - `link_expired`, `link_used`, `link_invalid`, `link_disabled`, `link_mismatch`, `link_admin`, `sso_seat_limit`, `sso_email_taken`
- 시험 `tests/batch-0413.test.ts`:
  - 맞음 / 태그 변조 / 다른 slug / 판 번호 / 181초 / 61초 앞섬 / 칸 꼴(긴 name·이메일 아님·jti) / 부서 맞추기 / 도메인 / 마이그레이션 칸 이름

### Task 2 — 흐름 `src/lib/sso-link.ts`

- `LinkIo`:
  - 읽기: `loadOrgBySlug`, `loadLink`, `provisionDepartment`, `findBySubject`, `findUser`
  - 확인: `claimJti(orgId, key, expiresAt) → boolean`, `checkSeats(deptId)`, `checkEmailElsewhere(email, orgId)`, `departmentInOrg`
  - 쓰기: `createUser`, `bindSubject`, `unbindSubject`, `setConsent`, `syncDepartment`, `lockIfDormant`
  - 기록·세션: `record`, `logProvisioned`, `mintSession(user, maxAgeS)`
- `finishLinkLogin(slug, token, io, secret) → { redirect; session?; pending? }`
  - 이미 동의한 직원 → 세션.
  - 새 사람이거나 동의 전 → 대기 쿠키(`sealPending`, 10분)와 `/sso/consent`.
- `finishConsent(pendingCookie, accept, io, secret) → { redirect; session?; maxAgeS? }` — 모든 조건을 다시 확인한 뒤 만들기·동의 기록.
- 대기 쿠키는 `source: 'link' | 'oidc'`를 싣는다. OIDC에서 온 것은 30일 세션.
- 시험: 가짜 io로 설계 10절 목록 + 위 '미리 짚을 것' 1~5.

### Task 3 — OIDC 자동 등록 (`org-sso.ts` `finishSso`)

- 직원이 없고, 대기 부서가 있고, `email_domains`가 비지 않았으면 → 부서 결정(`groupDepartment` → 대기) → 대기 쿠키(`source: 'oidc'`, sub = OIDC sub, issuer) → `/sso/consent`.
- 동의 뒤에는 `finishConsent`가 만들고, 관리자 그룹(0115) 규칙을 적용한 뒤 30일 세션을 준다.
- `finishSso` 반환에 `pending?` 추가. 시험은 `batch-0413`에.

### Task 4 — 라우트·화면·미들웨어

- `GET /api/sso/[slug]/link`, `POST /api/sso/consent`(폼: accept), 화면 `src/app/sso/consent/page.tsx`(대기 쿠키를 서버에서 열어 이름·이메일·부서·항목 표시).
- callback 라우트가 `pending`이면 쿠키를 심는다.
- 미들웨어 `SIGN_IN_PAGES`에 `sso`. `route-auth` 예외 두 줄, `api-route-ids` 두 줄.
- 대기 쿠키 이름 `workon_sso_pending`, path `/`, 10분, httpOnly, lax.

### Task 5 — 관리자 설정·목록·비밀번호 찾기

- `GET`·`PUT /api/admin/sso/link`: 켜기·도메인·짝 표, `provisionDepartmentId`.
- `POST /api/admin/sso/link/key`: 키 만들기 — 한 번 보임.
- 권한: 기관 전체 관리자만, 대리 접근 403. 보안 로그 `org_sso_link_changed`·`org_sso_link_key_created`(high).
- `OrgSsoPanel` 아래 `OrgSsoLinkPanel`.
- 사용자 목록 select에 `sso_provisioned_at`, 표시 '그룹웨어로 등록됨'.
- `password-reset-mail.ts` `resettable`이 `sso_provisioned_at`이 있으면 거짓.
- 새 보안 사건 이름표는 `security-event-text.ts`에 둔다.

### Task 6 — 문서·검증

- `docs/GROUPWARE_LINK_LOGIN.md`: 규격 + 예제 Node·Java·C#·PHP·Python. Node 예제는 시험이 그대로 돌려 `openLinkToken`으로 연다.
- CLAUDE.md 표에 한 줄.
- 검증: `tsc --noEmit`, 새 시험 + `route-auth`·`batch-0270`·`batch-0116`(시험 DB)·`batch-0381`·`batch-0261`·`batch-0157`·`batch-0271`.
