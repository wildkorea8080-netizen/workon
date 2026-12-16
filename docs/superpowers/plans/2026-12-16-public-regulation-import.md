# 공개 규정 가져오기 1단계(법제처) — 구현 계획

설계: `docs/superpowers/specs/2026-12-16-public-regulation-import-design.md`

## 정해 둔 것
- 자료원: `law.go.kr/DRF` `target=pi`(공공기관)·`public`(지방공사·공단). 목록 `lawSearch.do?query={기관명}&display=100`(5쪽까지), 본문 `lawService.do?ID={행정규칙일련번호}`(봉투 `AdmRulService` — `조문내용` 글 배열·`부칙.부칙내용` 배열·`별표.별표단위[]{별표번호,별표제목,별표서식파일링크}`).
- 별표 파일은 `https://www.law.go.kr` + `별표서식파일링크`(공개 내려받기, OC 없음 — HWP 5.0 확인). 파일 이름은 `Content-Disposition`.
- 본문 파일은 `.txt`. 담당자명·전화번호는 싣지 않는다(개인정보). 출처 주소는 `https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq={일련번호}`(OC 없음).
- 문서 `metadata.source = { provider: 'law.go.kr', target, ruleId, seq, effective, appendix? }`. 마이그레이션 없음.
- 한 번에 넣는 규정 20개(함수 시간 안 — 화면이 묶음으로 나눠 보냄).
- 기관 전체 관리자만. 보안 로그 `public_rules_imported`(low).

## 할 일
1. `src/lib/public-rules/spec.ts`(잎 파일) — `parseRuleList`·`renderRuleFile`·`ruleStatus`·`sourceOf`·`orgNameKey` + 시험 `tests/batch-0458.test.ts`(합성 응답).
2. `src/lib/public-rules/law-client.ts` — 목록·본문·별표 내려받기(시간 제한·거절 알림, 키를 글에 싣지 않음).
3. `src/lib/public-rules/import.ts` — 목록에 상태 붙이기, 넣기(저장소 올리기 → 행 → 읽기, 개정이면 `replaces_id`), 시험(가짜 의존).
4. `src/app/api/admin/public-rules/route.ts`(GET 목록·POST 넣기) + `API_ROUTES` + 보안 이벤트 이름표.
5. `src/components/admin/PublicRulesPanel.tsx` — 문서 화면에 접힌 칸.
6. 이 PC에서 실제 법제처로 확인(시험 DB·시험 보관함만).
