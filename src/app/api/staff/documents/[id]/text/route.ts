import { NextResponse, type NextRequest } from 'next/server';
import { findStaffDocument, staffDocDeps } from '@/lib/staff-ask/documents';
import { NO_STORE, staffAccessOr, staffError } from '@/lib/staff-ask/http';
import { STAFF_ASK_MESSAGES } from '@/lib/staff-ask/spec';
import { readOriginalText } from '@/lib/source-original';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 직원 바로 묻기 근거 창의 '원문에서 보기'(0143) — 원본을 글로(대화의 `…/text`와 같은 응답 꼴). 열쇠(머리글)·고른 비서의 문서만. `?common=1`
 */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const access = await staffAccessOr(request);
  if (access instanceof Response) return access;
  if (!UUID.test(params.id)) return staffError(STAFF_ASK_MESSAGES.docNotFound, 404);
  let doc;
  try {
    doc = await findStaffDocument(access, params.id, request.nextUrl.searchParams.get('common') === '1', staffDocDeps());
  } catch {
    return staffError('원본을 지금 불러올 수 없습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  }
  if (!doc) return staffError(STAFF_ASK_MESSAGES.docNotFound, 404);
  const read = await readOriginalText(doc.storage_path, doc.file_name);
  if (!read.ok) return staffError(read.message, read.status);
  return NextResponse.json({ ok: true, data: { fileName: doc.file_name, text: read.text, truncated: read.truncated } }, { headers: NO_STORE });
}
