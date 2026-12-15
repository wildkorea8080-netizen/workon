import { NextResponse, type NextRequest } from 'next/server';
import { findStaffDocument, staffDocDeps } from '@/lib/staff-ask/documents';
import { NO_STORE, staffAccessOr, staffError } from '@/lib/staff-ask/http';
import { STAFF_ASK_MESSAGES } from '@/lib/staff-ask/spec';
import { originalUrl, parsePage, signOriginal } from '@/lib/source-original';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 직원 바로 묻기 근거 창의 '원본 열기'(0143) — 로그인 없이 열쇠(머리글)로. 고른 비서의 문서·기관 유형의 공통 문서만, 그 밖은 404.
 * 열쇠가 머리글에 있어 링크로 열 수 없으니 307 대신 60초 서명 주소를 JSON으로 준다(화면이 새 탭으로 연다). `?common=1`·`?page=N`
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
  const signed = await signOriginal(doc.storage_path);
  if (!signed) return staffError('원본을 지금 열 수 없습니다. 잠시 뒤 다시 시도해 주세요.', 503);
  const url = originalUrl(signed, doc.file_name, doc.file_type, parsePage(request.nextUrl.searchParams.get('page')));
  return NextResponse.json({ ok: true, data: { url } }, { headers: NO_STORE });
}
