/**
 * 올릴 때 개인정보 차단(2026-12-24, A1) — 서버 쪽 판정과 기록. 검사 규칙은 잎 파일 `pii-scan.ts`.
 *
 * 문서 올리기 확인·기관 API 문서 등록은 원본을 글로 읽어(`checkOriginalForPii`), 자료함 담기·대화 첨부는 이미 읽은 글로
 * (`piiVerdictOfText`) 판정한다. 판정은 넷 —
 *  - passed: 검사했고 걸리지 않음
 *  - skipped: 글을 읽을 수 없는 파일(스캔 PDF 등)·너무 큰 파일 — 받되 '검사 못 함'으로 표시
 *  - unavailable: 저장소·읽기 장애 — **올리지 않는다**(검사하지 못한 파일을 통과시키지 않는다)
 *  - blocked: 걸림 — 종류와 건수만(값은 어디에도 싣지 않는다)
 */
import { scanPii, piiBlockMessage, type PiiFinding } from '@/lib/pii-scan';
import { logSecurityEvent } from '@/lib/security-log';

export type PiiUploadWhere = 'document' | 'org_api' | 'library' | 'attachment';

export type PiiVerdict =
  | { verdict: 'passed' }
  | { verdict: 'skipped' }
  | { verdict: 'unavailable' }
  | { verdict: 'blocked'; findings: PiiFinding[]; message: string };

export const PII_CHECK_UNAVAILABLE_MESSAGE = '개인정보 검사를 지금 하지 못했습니다. 잠시 뒤 다시 올려 주세요.';

type OriginalRead = { ok: true; text: string } | { ok: false; status: number };

/** 읽은 글 → passed | blocked. 글이 없으면(읽지 못함) skipped */
export function piiVerdictOfText(text: string | null, what: string): PiiVerdict {
  if (text === null) return { verdict: 'skipped' };
  const findings = scanPii(text);
  if (findings.length === 0) return { verdict: 'passed' };
  return { verdict: 'blocked', findings, message: piiBlockMessage(findings, what) };
}

/** 원본 읽기 결과 → 판정. 읽을 수 없는 파일(422)·너무 큼(413)은 skipped, 그 밖의 실패는 unavailable */
export function piiVerdictOf(read: OriginalRead, what = '올리지 않았습니다'): PiiVerdict {
  if (read.ok) return piiVerdictOfText(read.text, what);
  return read.status === 422 || read.status === 413 ? { verdict: 'skipped' } : { verdict: 'unavailable' };
}

type ReadOriginal = (storagePath: string, fileName: string) => Promise<OriginalRead>;

/**
 * 이보다 큰 원본은 읽지 않고 skipped — 첨부 읽개는 10MB(첨부 상한)까지만 써 봤다. 메모리 초과·시간 초과는 잡을 수 없어,
 * 읽다 죽으면 그 파일은 영영 올릴 수 없게 된다(검사 전에는 NODA가 받던 파일)
 */
export const PII_CHECK_MAX_BYTES = 10 * 1024 * 1024;

/** 저장소 원본을 글로 읽어 판정한다 — 던지지 않는다(예외는 unavailable). `sizeBytes`가 상한을 넘으면 읽지 않는다 */
export async function checkOriginalForPii(storagePath: string, fileName: string, read?: ReadOriginal, sizeBytes?: number): Promise<PiiVerdict> {
  if (typeof sizeBytes === 'number' && sizeBytes > PII_CHECK_MAX_BYTES) return { verdict: 'skipped' };
  try {
    const reader = read ?? (await import('@/lib/source-original')).readOriginalText;
    return piiVerdictOf(await reader(storagePath, fileName));
  } catch {
    return { verdict: 'unavailable' };
  }
}

/** 막은 사실을 보안 로그에 — 종류·건수·자리·파일 이름만(찾은 값 없음) */
export async function logPiiBlock(input: {
  departmentId: string;
  userId: string;
  where: PiiUploadWhere;
  fileName: string;
  findings: PiiFinding[];
  extra?: Record<string, unknown>;
}): Promise<void> {
  await logSecurityEvent(input.departmentId, input.userId, 'file_upload_blocked', {
    reason: 'personal_info',
    where: input.where,
    filename: input.fileName,
    findings: input.findings,
    ...input.extra,
  }, 'high');
}
