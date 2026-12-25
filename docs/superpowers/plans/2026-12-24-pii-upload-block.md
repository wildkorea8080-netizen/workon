# 올릴 때 개인정보 차단 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 주민·외국인등록번호, 카드번호, 휴대전화 번호 여럿이 든 파일을 문서 올리기·기관 API 문서 등록·자료함 담기·대화 첨부에서 막는다.

**Architecture:** 아무것도 가져오지 않는 검사기(`pii-scan.ts`)가 글에서 종류별 건수를 낸다. 서버 도우미(`pii-upload-check.ts`)가 "원본 읽기 결과 → 판정"과 보안 로그를 맡고, 네 곳은 이 도우미만 부른다. 마이그레이션은 없다(`documents.metadata.pii_check`는 jsonb).

**Tech Stack:** Next.js 14 라우트, TypeScript, Vitest, Supabase(서비스 키).

**Spec:** `docs/superpowers/specs/2026-12-24-pii-upload-block-design.md` — 구현 전에 끝까지 읽는다. 이 저장소의 규칙은 `CLAUDE.md`.

## Global Constraints

- 찾은 값(번호)을 응답·화면·기록·콘솔에 싣지 않는다. 종류와 건수만.
- `src/lib/filter.ts`의 동작을 바꾸지 않는다(`tests/filter.test.ts`·`tests/batch-0169.test.ts`·`tests/batch-0170.test.ts`가 그대로 통과).
- `src/lib/pii-scan.ts`는 `import`가 하나도 없다(브라우저에서 돈다).
- 보안 로그는 `logSecurityEvent`로만, `await`로 부른다. 사건 종류는 이미 있는 `'file_upload_blocked'`, severity `'high'`.
- 응답 꼴은 `{ ok: false, error: { message } }`, 한국어. `ok: false`는 실패 상태 코드와 함께.
- 저장소 장애로 검사하지 못한 문서는 통과시키지 않는다(503).
- 새 시험 파일은 `tests/batch-0465.test.ts`부터 차례로.
- 커밋은 로컬에만 한다. 푸시·배포하지 않는다.
- 커밋 메시지 끝: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

## Review Focus

1. **표에서 온 글의 이웃 칸** — 날짜 열 `900101` 옆 금액 열 `1234567`(탭·줄바꿈·`|` 사이)은 주민등록번호가 아니다. → Task 1 시험.
2. **13자리·16자리 일련번호** — 접수번호·관리번호·사업 코드가 붙여 쓴 주민등록번호·카드번호로 걸리면 예산표를 못 올린다. 붙여 쓴 13자리는 검증 숫자, 16자리는 Luhn + 첫 자리. → Task 1 시험.
3. **담당자 연락처가 든 규정** — 휴대전화 1~2개는 통과, 같은 번호가 여러 번 나와도 한 개로 센다. → Task 1 시험.
4. **막힌 뒤 다시 누름** — 문서 확인을 다시 보내면 원본이 없어 413이 오고 행은 여전히 없다. 첨부 확인을 다시 보내면 같은 `failed` 행과 같은 이유가 온다. → Task 2·3 시험.
5. **큰 글** — 20만 자 글을 검사해도 1초 안에 끝난다(겹친 수량자 없음). → Task 1 시험.

---

### Task 1: 검사기 `pii-scan.ts`

**Files:**
- Create: `src/lib/pii-scan.ts`
- Test: `tests/batch-0465.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type PiiKind = 'resident_number' | 'card_number' | 'mobile_phone';
  export interface PiiFinding { kind: PiiKind; count: number }
  export const PII_MOBILE_MIN = 3;
  export const PII_KIND_LABEL: Record<PiiKind, string>; // '주민등록번호 꼴' | '카드번호 꼴' | '휴대전화 번호'
  export function scanPii(text: string): PiiFinding[];   // 막을 것만, 종류 순서는 위 타입 순서. 없으면 []
  export function piiBlockMessage(findings: PiiFinding[], what: string): string;
  ```

- [ ] **Step 1: 실패하는 시험 쓰기** — `tests/batch-0465.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { scanPii, piiBlockMessage } from '@/lib/pii-scan';

const kinds = (t: string) => scanPii(t).map((f) => `${f.kind}:${f.count}`);
// 검증 숫자가 맞는 시험용 번호(실제 사람의 것이 아님): 내국인 식으로 계산한 900101-1234568
const RRN = '900101-1234568';

describe('scanPii — 걸려야 하는 것', () => {
  it('하이픈·줄표·공백 한 칸으로 쓴 주민등록번호', () => {
    expect(kinds(`성명 홍길동 ${RRN}`)).toEqual(['resident_number:1']);
    expect(kinds('900101 - 1234567')).toEqual(['resident_number:1']);
    expect(kinds('900101 1234567')).toEqual(['resident_number:1']);
    expect(kinds('900101–1234567')).toEqual(['resident_number:1']);
  });
  it('붙여 쓴 13자리는 검증 숫자가 맞을 때만', () => {
    expect(kinds('9001011234568')).toEqual(['resident_number:1']);
    expect(kinds('9001011234567')).toEqual([]);
  });
  it('보이지 않는 글자를 끼워도', () => {
    expect(kinds('900101\u200B-1234567')).toEqual(['resident_number:1']);
  });
  it('카드번호 세 꼴(검증식 통과)', () => {
    for (const c of ['4111111111111111', '4111 1111 1111 1111', '4111-1111-1111-1111']) expect(kinds(c)).toEqual(['card_number:1']);
  });
  it('서로 다른 휴대전화 번호 3개', () => {
    expect(kinds('010-1111-2222, 01033334444, 010 5555 6666')).toEqual(['mobile_phone:3']);
  });
  it('같은 값은 한 번만 세고 종류는 정해진 순서', () => {
    expect(kinds(`${RRN} ${RRN} 4111111111111111`)).toEqual(['resident_number:1', 'card_number:1']);
  });
});

describe('scanPii — 걸리면 안 되는 것', () => {
  it.each([
    ['연도 넷', '2023 2024 2025 2026'],
    ['금액 둘', '500000 1200000'],
    ['날짜가 아닌 여섯 자리', '991301-1234567'],
    ['뒤 첫 자리 9', '900101-9234567'],
    ['표의 이웃 칸(탭)', '900101\t1234567'],
    ['표의 이웃 칸(줄바꿈)', '900101\n1234567'],
    ['표의 이웃 칸(|)', '| 900101 | 1234567 |'],
    ['검증식이 틀린 16자리', '4111111111111112'],
    ['발급사 첫 자리가 아닌 16자리', '1111111111111117'],
    ['17자리의 일부', '41111111111111110'],
    ['휴대전화 2개', '010-1111-2222 010-3333-4444'],
    ['같은 휴대전화 세 번', '010-1111-2222 01011112222 010 1111 2222'],
    ['사무실 번호', '02-123-4567 031-123-4567 070-1234-5678 1588-1234'],
    ['나라장터 공고번호', '20261112345-00'],
    ['빈 글', ''],
  ])('%s', (_name, text) => expect(scanPii(text)).toEqual([]));
});

describe('문구·크기·잎 파일', () => {
  it('종류와 건수만 싣고 값은 싣지 않는다', () => {
    const msg = piiBlockMessage(scanPii(`${RRN} 010-1111-2222 010-3333-4444 010-5555-6666`), '올리지 않았습니다');
    expect(msg).toBe('주민등록번호 꼴 1곳, 휴대전화 번호 3개가 있어 올리지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.');
    expect(msg).not.toContain('900101');
  });
  it('20만 자도 1초 안에', () => {
    const big = ('서울시강남구 1,234,567원 900101 ' + '0'.repeat(40) + '\n').repeat(3000).slice(0, 200_000);
    const t = Date.now(); scanPii(big); expect(Date.now() - t).toBeLessThan(1000);
  });
  it('아무것도 가져오지 않는다', () => {
    expect(readFileSync('src/lib/pii-scan.ts', 'utf8')).not.toMatch(/^\s*import\s/m);
  });
});
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/batch-0465.test.ts` → `Cannot find module '@/lib/pii-scan'`

- [ ] **Step 3: `src/lib/pii-scan.ts` 구현**

규칙(스펙의 표 그대로):
- 맞추기 전에 `text.replace(/\p{Cf}/gu, '')`.
- 주민등록번호(사이 글자 있음): `(?<!\d)YYMMDD(?: ?[-–—] ?| )[1-8]\d{6}(?!\d)` — 월 01~12·일 01~31. 사이 글자는 줄표(앞뒤 공백 한 칸까지) 또는 공백 한 칸. `\s`를 쓰지 않는다.
- 주민등록번호(붙여 쓴 13자리): `(?<!\d)…(?!\d)`이고 검증 숫자가 맞을 때만. 가중치 `2,3,4,5,6,7,8,9,2,3,4,5`로 앞 12자리를 곱해 더한 합 `s`에 대해 마지막 자리가 `(11 - s % 11) % 10`(내국인) 또는 `(13 - s % 11) % 10`(외국인)이면 받는다.
- 카드번호: `(?<![\d-])\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}(?![\d-])`, 숫자만 16자리, 첫 자리가 `3·4·5·6·9`, Luhn 통과. Luhn은 이 파일에 따로 둔다(`filter.ts`에서 가져오지 않는다 — 잎 파일).
- 휴대전화: `(?<!\d)01[016789][- ]?\d{3,4}[- ]?\d{4}(?!\d)`, 숫자만 남긴 값으로 서로 다른 개수가 `PII_MOBILE_MIN` 이상일 때만 finding.
- 건수는 숫자만 남긴 값의 서로 다른 개수.
- `piiBlockMessage`: 주민등록번호·카드번호는 `N곳`, 휴대전화는 `N개`, 쉼표로 잇고 `가 있어 {what}. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.`

- [ ] **Step 4: 통과 확인** — `npx vitest run tests/batch-0465.test.ts` → 전부 PASS

- [ ] **Step 5: 커밋** — `git add src/lib/pii-scan.ts tests/batch-0465.test.ts && git commit -m "feat: 파일용 개인정보 검사기(pii-scan)"`

---

### Task 2: 서버 도우미 + 문서 올리기 확인 + 기관 API 문서 등록

**Files:**
- Create: `src/lib/pii-upload-check.ts`
- Modify: `src/app/api/documents/confirm/route.ts` (파일 형식·확장자 검사 뒤, `checkUploadTargets` 앞)
- Modify: `src/lib/org-api/document-write.ts` `createOrgApiDocument` (확장자 검사 뒤, `creatorActor` 앞)
- Modify: `src/lib/document-upload.ts` `buildNewDocumentRows` (선택 인자 `piiCheck`)
- Test: `tests/batch-0466.test.ts`

**Interfaces:**
- Consumes: Task 1의 `scanPii`·`piiBlockMessage`·`PiiFinding`; `readOriginalText(storagePath, fileName)`(`src/lib/source-original.ts` — `{ ok: true, text, truncated } | { ok: false, status, message }`).
- Produces:
  ```ts
  export type PiiUploadWhere = 'document' | 'org_api' | 'library' | 'attachment';
  export type PiiVerdict =
    | { verdict: 'passed' }
    | { verdict: 'skipped' }                                   // 읽을 수 없는 파일(422)·너무 큼(413)
    | { verdict: 'unavailable' }                               // 저장소·읽기 장애(그 밖의 실패)
    | { verdict: 'blocked'; findings: PiiFinding[]; message: string };
  export const PII_CHECK_UNAVAILABLE_MESSAGE = '개인정보 검사를 지금 하지 못했습니다. 잠시 뒤 다시 올려 주세요.';
  /** 순수 — 읽기 결과를 판정으로 */
  export function piiVerdictOf(read: { ok: true; text: string } | { ok: false; status: number }, what?: string): PiiVerdict;
  /** 글만 있을 때(자료함·첨부) — passed | blocked */
  export function piiVerdictOfText(text: string | null, what: string): PiiVerdict; // null이면 skipped
  /** 원본을 읽어 판정 — 던지지 않는다(예외는 unavailable) */
  export async function checkOriginalForPii(storagePath: string, fileName: string, read?: typeof readOriginalText): Promise<PiiVerdict>;
  /** 보안 로그 — details는 { reason: 'personal_info', where, filename, findings, ...extra } */
  export async function logPiiBlock(input: { departmentId: string; userId: string; where: PiiUploadWhere; fileName: string; findings: PiiFinding[]; extra?: Record<string, unknown> }): Promise<void>;
  ```
  `buildNewDocumentRows`에 선택 인자 `piiCheck?: 'passed' | 'skipped'` — 있으면 모든 행의 `metadata`가 `{ pii_check: 값 }`, 없으면 지금처럼 `{}`.

- [ ] **Step 1: 실패하는 시험 쓰기** — `tests/batch-0466.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { piiVerdictOf, piiVerdictOfText, checkOriginalForPii, PII_CHECK_UNAVAILABLE_MESSAGE } from '@/lib/pii-upload-check';
import { buildNewDocumentRows } from '@/lib/document-upload';

describe('piiVerdictOf', () => {
  it('걸리면 blocked — 문구에 값이 없다', () => {
    const v = piiVerdictOf({ ok: true, text: '홍길동 900101-1234567' });
    expect(v.verdict).toBe('blocked');
    if (v.verdict === 'blocked') {
      expect(v.findings).toEqual([{ kind: 'resident_number', count: 1 }]);
      expect(v.message).toBe('주민등록번호 꼴 1곳이 있어 올리지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.');
    }
  });
  it('깨끗하면 passed', () => expect(piiVerdictOf({ ok: true, text: '제1조(목적)' })).toEqual({ verdict: 'passed' }));
  it('읽을 수 없는 파일·너무 큰 파일은 skipped', () => {
    expect(piiVerdictOf({ ok: false, status: 422 })).toEqual({ verdict: 'skipped' });
    expect(piiVerdictOf({ ok: false, status: 413 })).toEqual({ verdict: 'skipped' });
  });
  it('그 밖의 실패는 unavailable', () => {
    for (const status of [500, 503, 404]) expect(piiVerdictOf({ ok: false, status })).toEqual({ verdict: 'unavailable' });
  });
  it('글이 없으면 skipped, 있으면 검사', () => {
    expect(piiVerdictOfText(null, '담지 않았습니다')).toEqual({ verdict: 'skipped' });
    expect(piiVerdictOfText('4111 1111 1111 1111', '담지 않았습니다').verdict).toBe('blocked');
  });
});

describe('checkOriginalForPii', () => {
  it('읽개가 던져도 unavailable', async () => {
    expect(await checkOriginalForPii('p', 'a.hwpx', async () => { throw new Error('x'); })).toEqual({ verdict: 'unavailable' });
  });
  it('읽은 글로 판정', async () => {
    const v = await checkOriginalForPii('p', 'a.txt', async () => ({ ok: true, text: '010-1111-2222 010-3333-4444 010-5555-6666', truncated: false }));
    expect(v.verdict).toBe('blocked');
  });
});

describe('buildNewDocumentRows의 pii_check', () => {
  const base = { ids: ['11111111-1111-4111-8111-111111111111'], agentIds: ['22222222-2222-4222-8222-222222222222'], targets: [], departmentId: 'd', userId: 'u', storagePath: 'p', fileName: 'a.txt', fileType: null, title: 'a', visibility: 'organization' as const, now: new Date(0) };
  it('주면 metadata에, 안 주면 빈 객체', () => {
    // targets의 실제 꼴은 document-upload.ts를 보고 맞춘다 — 여기서는 metadata만 본다
    expect(buildNewDocumentRows({ ...base, piiCheck: 'skipped' } as never)[0].metadata).toEqual({ pii_check: 'skipped' });
    expect(buildNewDocumentRows(base as never)[0].metadata).toEqual({});
  });
});

describe('두 곳에 걸려 있다(소스)', () => {
  const confirm = readFileSync('src/app/api/documents/confirm/route.ts', 'utf8');
  const orgApi = readFileSync('src/lib/org-api/document-write.ts', 'utf8');
  it('문서 확인: 검사가 대상 비서 검사·행 만들기보다 앞', () => {
    const at = confirm.indexOf('checkOriginalForPii(');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(confirm.indexOf('checkUploadTargets('));
    expect(at).toBeGreaterThan(confirm.indexOf('file.ext !== parsed.ext'));
    expect(confirm).toContain('PII_CHECK_UNAVAILABLE_MESSAGE');
    expect(confirm).toMatch(/await logPiiBlock\(/);
    expect(confirm).toMatch(/piiCheck:/);
  });
  it('기관 API: 검사가 creatorActor보다 앞이고 code가 실린다', () => {
    const at = orgApi.indexOf('checkOriginalForPii(');
    expect(at).toBeGreaterThan(orgApi.indexOf('file.ext !== parsed.ext'));
    expect(at).toBeLessThan(orgApi.indexOf('const actor = await creatorActor(ctx)'));
    expect(orgApi).toContain("code: 'personal_info'");
    expect(orgApi).toMatch(/await logPiiBlock\(/);
  });
  it('문구', () => expect(PII_CHECK_UNAVAILABLE_MESSAGE).toBe('개인정보 검사를 지금 하지 못했습니다. 잠시 뒤 다시 올려 주세요.'));
});
```

`buildNewDocumentRows` 시험의 `targets` 값은 `src/lib/document-upload.ts`의 실제 타입을 보고 올바른 최소 값으로 바꾼다(`as never`를 남기지 않는다).

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/batch-0466.test.ts` → 모듈 없음

- [ ] **Step 3: `src/lib/pii-upload-check.ts` 구현** — 위 Interfaces 그대로. `piiVerdictOf`의 기본 `what`은 `'올리지 않았습니다'`. `logPiiBlock`은 `logSecurityEvent(departmentId, userId, 'file_upload_blocked', { reason: 'personal_info', where, filename: fileName, findings, ...extra }, 'high')`.

- [ ] **Step 4: `buildNewDocumentRows`에 `piiCheck` 더하기** — 주면 `metadata: { pii_check: piiCheck }`.

- [ ] **Step 5: 문서 확인 라우트에 걸기** — `file.ext !== parsed.ext` 블록 바로 뒤:
  - `blocked` → `await logPiiBlock({ …, where: 'document' })` → `await discardObject(storagePath)` → `jsonError(v.message, 422)`
  - `unavailable` → `jsonError(PII_CHECK_UNAVAILABLE_MESSAGE, 503)` (원본은 지우지 않는다)
  - `passed`·`skipped` → 그 값을 `buildNewDocumentRows`의 `piiCheck`로
  - 파일 맨 위에 `export const maxDuration = 300;`(20MB 원본을 읽는다 — `/api/attachments`와 같은 값)

- [ ] **Step 6: 기관 API 등록에 걸기** — `createOrgApiDocument`의 확장자 검사 뒤 같은 세 갈래. `blocked`는 `await discard(input.path)` 뒤 `{ status: 422, message: v.message, code: 'personal_info' }`, 로그 `extra: { via: 'org_api', key_id: ctx.keyId }`·`where: 'org_api'`. `unavailable`은 `{ status: 503, message: PII_CHECK_UNAVAILABLE_MESSAGE }`. `Out` 타입에 `code`가 이미 있는지 보고(묻기 끝점의 `documents_unavailable`이 쓰는 길) 없으면 그 길을 따라 더한다.

- [ ] **Step 7: 통과 확인** — `npx vitest run tests/batch-0466.test.ts tests/document-upload.test.ts tests/document-routes.test.ts tests/batch-0278.test.ts` → 전부 PASS

- [ ] **Step 8: 타입 검사** — `npx tsc --noEmit --incremental false` → 오류 0

- [ ] **Step 9: 커밋** — `git commit -m "feat: 문서 올리기·기관 API 등록에 개인정보 검사"`

---

### Task 3: 대화 첨부 확인 + 자료함 담기

**Files:**
- Modify: `src/lib/attachments/store.ts` `confirmUpload` (`readAttachment` 바로 뒤, 읽은 내용을 저장소에 올리기 **전**)
- Modify: `src/lib/my-library.ts` 담기 함수(`io.copyObject`·`io.readContent`의 `Promise.all` 바로 뒤)
- Test: `tests/batch-0467.test.ts`

**Interfaces:**
- Consumes: Task 2의 `piiVerdictOfText`·`logPiiBlock`.
- Produces: 없음(동작만).

- [ ] **Step 1: 실패하는 시험 쓰기** — `tests/batch-0467.test.ts`

먼저 `tests/attachments-store.test.ts`와 자료함 시험(`tests/batch-0281.test.ts`)이 `confirmUpload`·담기를 가짜 저장소·가짜 `io`로 돌리는 방식을 읽고 같은 도우미로 쓴다. 시험 이름과 단언:

```ts
// 첨부
it('주민등록번호가 든 txt 첨부는 failed로 끝나고 이유가 실린다', …)
//   결과: { ok: true }, attachment.status === 'failed',
//   attachment.error === '주민등록번호 꼴 1곳이 있어 붙이지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.'
//   저장소에서 원본 경로가 지워짐, 읽은 내용(.json)은 올라간 적 없음
it('같은 확인을 다시 보내면 같은 failed 행이 온다(읽기를 되풀이하지 않음)', …)
it('보안 로그에 where: attachment·종류·건수가 남고 번호는 없다', …)
//   JSON.stringify(로그 details)에 '900101' 없음
it('깨끗한 첨부는 지금처럼 ready', …)
it('사용 기록 file_attached에는 여전히 파일 이름이 없다', …)

// 자료함
it('개인정보가 든 글이면 담지 않고 422 — 사본을 지운다', …)
//   결과: { ok: false, status: 422, message: '카드번호 꼴 1곳이 있어 담지 않았습니다. 개인정보를 지우거나 가린 뒤 다시 올려 주세요.' }
//   io.removeObject가 새 사본 경로로 불림, io.insert는 안 불림
it('글을 읽지 못했으면(null) 지금처럼 담는다', …)
it('깨끗한 글이면 지금처럼 담는다', …)
```

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/batch-0467.test.ts` → 새 시험 FAIL(첨부가 ready로 끝남, 자료함이 담김)

- [ ] **Step 3: `confirmUpload`에 걸기** — `const extract = await readAttachment(bytes, row.file_name);` 바로 뒤:
  - `piiVerdictOfText(extract.text, '붙이지 않았습니다')`가 `blocked`면: `await logPiiBlock({ departmentId: actor.departmentId, userId: actor.userId, where: 'attachment', fileName: row.file_name, findings })` → `await discardPending(actor.userId, row, v.message)` → 행을 다시 읽어(`fetchOwnRecord`) `{ ok: true, attachment: toClientRow(그 행) }`. 다시 읽지 못하면 `{ ok: false, status: 500, message: MSG_RETRY }`.
  - 읽은 내용 올리기·`ready` 기록은 타지 않는다.

- [ ] **Step 4: 자료함 담기에 걸기** — `copied` 판정 두 줄 뒤:
  - `piiVerdictOfText(content, '담지 않았습니다')`가 `blocked`면: `await io.removeObject(path)` → `await logPiiBlock({ departmentId: actor.departmentId, userId: actor.userId, where: 'library', fileName: source.file_name, findings })` → `{ ok: false, status: 422, message: v.message }`.

- [ ] **Step 5: 통과 확인** — `npx vitest run tests/batch-0467.test.ts tests/attachments-store.test.ts tests/batch-0281.test.ts tests/batch-0285.test.ts` → 전부 PASS

- [ ] **Step 6: 타입 검사** — `npx tsc --noEmit --incremental false` → 오류 0

- [ ] **Step 7: 커밋** — `git commit -m "feat: 대화 첨부·자료함 담기에 개인정보 검사"`

---

### Task 4: 화면 표시와 감사 문구

**Files:**
- Modify: `src/app/api/documents/route.ts` (목록 select에 `pii_check:metadata->>pii_check`)
- Modify: `src/components/admin/DocumentsManager.tsx` (상태 칩 옆 표시)
- Modify: `src/components/agents/DocumentsPanel.tsx` (같은 표시)
- Modify: `src/app/api/documents/assign/route.ts` (붙인 행이 원본의 `pii_check`를 이어받게)
- Modify: `src/lib/security-event-text.ts` `securityDetailParts`
- Test: `tests/batch-0468.test.ts`

**Interfaces:**
- Consumes: 문서 행의 `pii_check: 'passed' | 'skipped' | null`.
- Produces: `export const PII_CHECK_SKIPPED_NOTE = '개인정보 검사 못 함';` — `src/lib/pii-scan.ts`에 둔다(화면이 가져오는 잎 파일).

- [ ] **Step 1: 실패하는 시험 쓰기** — `tests/batch-0468.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { securityDetailParts } from '@/lib/security-event-text';
import { PII_CHECK_SKIPPED_NOTE } from '@/lib/pii-scan';

it('감사 상세: 종류와 건수로 풀고 값은 없다', () => {
  const parts = securityDetailParts('file_upload_blocked', { reason: 'personal_info', where: 'attachment', filename: '명단.xlsx', findings: [{ kind: 'resident_number', count: 2 }, { kind: 'mobile_phone', count: 5 }] });
  expect(parts.join(' · ')).toContain('개인정보(주민등록번호 꼴 2곳, 휴대전화 번호 5개)');
  expect(parts.join(' · ')).toContain('대화 첨부');
});
it('목록이 pii_check를 싣고 두 화면이 표시한다', () => {
  expect(readFileSync('src/app/api/documents/route.ts', 'utf8')).toContain('pii_check:metadata->>pii_check');
  for (const f of ['src/components/admin/DocumentsManager.tsx', 'src/components/agents/DocumentsPanel.tsx']) {
    const src = readFileSync(f, 'utf8');
    expect(src).toContain('PII_CHECK_SKIPPED_NOTE');
    expect(src).toMatch(/pii_check\s*===\s*'skipped'/);
  }
  expect(PII_CHECK_SKIPPED_NOTE).toBe('개인정보 검사 못 함');
});
it('붙인 행이 검사 표시를 이어받는다', () => {
  expect(readFileSync('src/app/api/documents/assign/route.ts', 'utf8')).toContain('pii_check');
});
```

`securityDetailParts`의 실제 인자 모양(둘째 인자 뒤에 이름 사전 등)은 파일을 보고 맞춘다. `where` 이름표: `document` 문서 올리기 · `org_api` 기관 API · `library` 자료함 · `attachment` 대화 첨부.

- [ ] **Step 2: 실패 확인** — `npx vitest run tests/batch-0468.test.ts` → FAIL

- [ ] **Step 3: 구현** — 목록 select·두 화면 표시(지금 읽기 상태 칩과 같은 모양의 회색 칩, 색은 `ws-*`만 — 관리자 화면에 남색·파랑을 직접 적지 않는다)·붙이기 이어받기·감사 문구.

- [ ] **Step 4: 통과 확인** — `npx vitest run tests/batch-0468.test.ts tests/batch-0157.test.ts tests/batch-0158.test.ts tests/batch-0342.test.ts tests/chat-documents-ui.test.ts` → 전부 PASS

- [ ] **Step 5: 화면 확인** — 로컬에서 관리자 문서 화면을 띄워 `pii_check`가 `skipped`인 행에 표시가 보이는지 본다. 띄우지 못했으면 그렇다고 기록한다.

- [ ] **Step 6: 커밋** — `git commit -m "feat: 개인정보 검사 못 한 문서 표시·감사 문구"`

---

### Task 5: 전체 확인과 문서

**Files:**
- Modify: `CLAUDE.md` ('파일 첨부' 절의 "금지어·개인정보 필터를 첨부 내용에 걸지 않습니다" 문단, 문서 업로드 절, 마이그레이션 표 위쪽 '— | …' 줄 하나)
- Modify: `docs/benchmarks/gov-ai-catalog/PLAN_2026-12-24.md` (A1 상태)

- [ ] **Step 1: 전체 시험** — `NODE_OPTIONS=--max-old-space-size=4096 npm test` → 실패 0. 이 PC에서 메모리로 끝까지 못 돌면 돈 파일 수를 기록한다.
- [ ] **Step 2: 타입 검사** — `npx tsc --noEmit --incremental false` → 오류 0
- [ ] **Step 3: 실제 파일로** — 시험이 쓰는 표준 양식(`assets/templates/*.hwpx`)과 예산표 엑셀 하나를 `readAttachment`로 읽어 `scanPii`가 `[]`인지 확인하는 줄을 `tests/batch-0465.test.ts`에 더한다.
- [ ] **Step 4: `CLAUDE.md` 고치기** — 사실만: 무엇을 막는지(세 종류·기준), 네 곳, 검사 못 한 경우의 처리, 한계(앞 20만 자·번호 꼴만·검사 전에 저장소에 잠깐 올라감), `tests/batch-0465~0468`. "첨부 내용에 걸지 않습니다" 문단은 "질문 필터는 걸지 않고 파일용 검사(`pii-scan.ts`)만 건다"로.
- [ ] **Step 5: 커밋** — `git commit -m "docs: 올릴 때 개인정보 차단"`
