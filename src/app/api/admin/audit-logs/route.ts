import { kstDay } from '@/lib/kst-time';
import { NextRequest, NextResponse } from 'next/server';
import { getServerAuthSession, isAdminSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { pagedRows } from '@/lib/paged-select';
import { SECURITY_EVENT_LABELS, SECURITY_SEVERITY_LABELS, securityDetailParts } from '@/lib/security-event-text';
import { managedDepartmentIdsOr503 } from '@/lib/managed-scope-response';
import { sumCostUsd, usdToKrw } from '@/lib/models';
import { logSecurityEvent } from '@/lib/filter';
import { csvCell } from '@/lib/csv-cell';

export const dynamic = 'force-dynamic';

/**
 * 감사 대응용 사용 내역 조회·추출.
 *
 * 공공기관은 감사나 정보공개 청구가 들어오면 "특정 기간, 특정 직원의 AI 사용
 * 내역"을 제출해야 합니다. 화면에 보이는 페이지만으로는 대응이 안 되므로
 * 기간 전체를 CSV로 내려받을 수 있어야 합니다.
 *
 * 조회 범위는 관리자의 관리 범위(자기 부서 + 하위 부서)로 한정됩니다.
 */

/** 한 번에 내보낼 수 있는 최대 건수. 그 이상은 기간을 나눠 받도록 안내한다. */
const MAX_EXPORT_ROWS = 50_000;

/**
 * 질문 원문 열람 기준.
 *
 * 직원이 무엇을 물었는지는 감사에 필요할 수 있지만, 상시로 열려 있으면
 * 근로자 감시가 된다. 감사 CSV는 정보공개 청구로 기관 밖에 나갈 수도 있다.
 * 그래서 기본은 가리고, 사유를 남기고 명시적으로 요청할 때만 연다.
 *
 * 저장 자체를 막지 않는 이유: 실제 감사에서 "무엇을 물었는지"를 제출하라는
 * 요구가 들어오면 없는 자료는 만들 수 없다. 수집은 하되 열람을 통제한다.
 */
const QUERY_PREVIEW_CHARS = 12;

/** 질문 원문을 앞 일부만 남기고 가린다. 무엇에 관한 건지는 알 수 있게 둔다. */
function maskQuery(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (trimmed.length <= QUERY_PREVIEW_CHARS) return `${trimmed} (…)`;
  return `${trimmed.slice(0, QUERY_PREVIEW_CHARS)}… (전문 비공개)`;
}
const DEFAULT_PAGE_SIZE = 100;

type LogKind = 'usage' | 'security' | 'access';

interface AuditRow {
  일시: string;
  구분: string;
  직원: string;
  이메일: string;
  부서: string;
  활동: string;
  상세: string;
  모델: string;
  입력토큰: number | '';
  출력토큰: number | '';
  '비용(원)': number | '';
}

/** 활동 코드 → 한국어. 감사 자료는 담당자가 바로 읽을 수 있어야 한다. */
const ACTION_LABEL: Record<string, string> = {
  chat_message: 'AI 대화',
  qna_search: '문서 질의응답',
  generate_report: '보고서 생성',
  document_ocr: '스캔 문서 판독',
  conversation_title: '대화 제목 생성',
  document_generated: '문서 파일 생성',
  file_attached: '파일 첨부',
  table_merged: '표 합치기',
  work_generate: '업무 파일 만들기(AI)',
  work_revise: '업무 문서 AI 수정',
  prompt_enhance: '프롬프트 다듬기',
  document_tag_suggest: '문서 태그 초안(AI)',
  rag_eval_answer: '문서 찾기 평가 답변(AI)',
  rag_eval_judge: '문서 찾기 평가 채점(AI)',
  app_batch_judge: '앱 일괄 실행 채점(AI)',
  answer_revised: '근거로 고쳐 쓰기(AI)',
  follow_up_suggest: '이어 물을 질문 제안(AI)',
  public_ask: '시민 상담(AI)',
  staff_ask: '직원 바로 묻기(AI)',
  create_agent: '비서 생성',
  add_forbidden_word: '금지어 추가',
  delete_forbidden_word: '금지어 삭제',
  activate_forbidden_word: '금지어 활성화',
  deactivate_forbidden_word: '금지어 비활성화',
};

/** 직원 접속 기록(0094) */
const ACCESS_LABEL: Record<string, string> = {
  login: '로그인',
  login_failed: '로그인 실패',
  login_locked: '로그인 잠김(실패 반복)',
  login_rejected: '로그인 거절(비활성·소속 없음)',
};

function formatDateTime(iso: string) {
  // 감사 자료는 한국 시간 기준으로 제출한다
  return new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
}

// CSV 한 칸은 `csvCell`(src/lib/csv-cell.ts) — 직원 이름·비서 이름·질문처럼 사용자가 정한 글이 '='로 시작하면 엑셀이 수식으로 실행했다(2026-11-18)

function toCsv(rows: AuditRow[]): string {
  if (rows.length === 0) return '조회된 내역이 없습니다.\n';
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => csvCell((row as any)[h])).join(',')),
  ];
  return lines.join('\r\n') + '\r\n';
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session?.user?.id || !isAdminSession(session)) {
      return NextResponse.json(
        { ok: false, error: { message: '관리자 권한이 필요합니다.' } },
        { status: 403 }
      );
    }

    const adminDeptId = session.user.departmentId;
    if (!adminDeptId) {
      return NextResponse.json(
        { ok: false, error: { message: '부서 정보를 찾을 수 없습니다.' } },
        { status: 403 }
      );
    }

    const managedDeptIds = await managedDepartmentIdsOr503(adminDeptId);
    if (managedDeptIds instanceof Response) return managedDeptIds;

    const { searchParams } = new URL(request.url);
    const kindParam = searchParams.get('kind') ?? 'usage';
    const kind: LogKind = kindParam === 'security' || kindParam === 'access' ? kindParam : 'usage';
    const userId = searchParams.get('userId') ?? '';
    const format = searchParams.get('format') ?? 'json';
    // 질문 원문 열람. 사유를 함께 받아 보안 로그에 남긴다.
    const revealQuery = searchParams.get('reveal') === 'true';
    const revealReason = (searchParams.get('reason') ?? '').trim();
    const page = Math.max(Number(searchParams.get('page')) || 1, 1);

    // 기간 미지정 시 최근 30일
    const to = searchParams.get('to')
      ? new Date(`${searchParams.get('to')}T23:59:59+09:00`)
      : new Date();
    const from = searchParams.get('from')
      ? new Date(`${searchParams.get('from')}T00:00:00+09:00`)
      : new Date(to.getTime() - 30 * 86400000);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return NextResponse.json(
        { ok: false, error: { message: '기간 형식이 올바르지 않습니다. (YYYY-MM-DD)' } },
        { status: 400 }
      );
    }
    if (from > to) {
      return NextResponse.json(
        { ok: false, error: { message: '시작일이 종료일보다 늦습니다.' } },
        { status: 400 }
      );
    }

    // 관리 범위 안의 직원만 대상으로 한다
    // 직원이 1,000명을 넘는 기관에서도 이름이 빠지지 않게 쪽마다 끝까지('(삭제된 계정)'으로 잘못 보이지 않게)
    const { data: members, error: membersError } = await pagedRows<any>((a, b, w) => supabaseAdmin
      .from('users')
      .select('id, full_name, email, department_id, departments(name)', w ? { count: 'exact' } : undefined)
      .in('department_id', managedDeptIds)
      .order('id').range(a, b));
    // 못 읽으면 내지 않는다(2026-11-20 — 예전엔 모든 줄이 '(삭제된 계정)'으로 보이고 감사 CSV에도 그렇게 나갔으며,
    // 직원을 골라 조회하면 '관리 권한이 없는 직원'(403)이라 답했다)
    if (membersError) {
      return NextResponse.json(
        { ok: false, error: { message: '직원 목록을 지금 읽지 못했습니다. 잠시 뒤 다시 조회해 주세요.' } },
        { status: 503 }
      );
    }

    // 명시적 제네릭이 없으면 [키, 값] 배열이 유니온으로 추론돼 Map 값 타입이 {}가 된다
    interface MemberInfo { name: string; email: string; dept: string }

    const memberMap = new Map<string, MemberInfo>(
      (members ?? []).map((m: any): [string, MemberInfo] => {
        const dept = Array.isArray(m.departments) ? m.departments[0] : m.departments;
        return [m.id, { name: m.full_name ?? '(이름 없음)', email: m.email, dept: dept?.name ?? '-' }];
      })
    );

    // 특정 직원 지정 시 관리 범위 안인지 확인
    if (userId && !memberMap.has(userId)) {
      return NextResponse.json(
        { ok: false, error: { message: '관리 권한이 없는 직원입니다.' } },
        { status: 403 }
      );
    }

    const isExport = format === 'csv';

    // 질문 원문을 열려면 사유가 있어야 한다. 사유 없는 열람은 거절한다 —
    // 기록만 남기고 통과시키면 사실상 상시 열람과 같아진다.
    if (revealQuery) {
      if (revealReason.length < 5) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              message:
                '질문 원문을 열람하려면 사유를 5자 이상 입력해야 합니다. 열람 사실은 보안 로그에 기록됩니다.',
            },
          },
          { status: 400 }
        );
      }

      // 누가·언제·왜 열었는지 남긴다. 열람 자체가 감사 대상이다.
      await logSecurityEvent(
        adminDeptId,
        session.user.id,
        'query_revealed',
        {
          reason: revealReason,
          target_user_id: userId || '(전체)',
          from: from.toISOString(),
          to: to.toISOString(),
          exported: isExport,
        },
        'high'
      );
    }

    const table = kind === 'security' ? 'security_logs' : kind === 'access' ? 'access_logs' : 'usage_logs';

    const build = (withCount: boolean) => {
      let query = supabaseAdmin
        .from(table)
        .select(
          kind === 'security'
            ? 'id, user_id, department_id, event_type, severity, details, created_at'
            : kind === 'access'
              ? 'id, user_id, department_id, action, ip_address, user_agent, created_at'
              : 'id, user_id, department_id, action, resource_type, details, created_at',
          withCount ? { count: 'exact' } : undefined
        )
        .in('department_id', managedDeptIds)
        .gte('created_at', from.toISOString())
        .lte('created_at', to.toISOString())
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (userId) query = query.eq('user_id', userId);
      return query;
    };

    // 내보내기는 쪽마다 끝까지(최대 5만 건). 예전에는 한도 5만(limit)이었지만 API가 1,000행까지만 돌려줘
    // 감사 자료 CSV가 **경고 없이 1,000건에서 잘렸다**(2026-11-05). 화면은 쓰던 대로 한 쪽만
    const result = isExport
      ? await pagedRows<any>((a, b, withCount) => build(withCount).range(a, b), { cap: MAX_EXPORT_ROWS })
      : await build(true).range((page - 1) * DEFAULT_PAGE_SIZE, page * DEFAULT_PAGE_SIZE - 1);
    const logs = result.data;
    const error = result.error;
    const count = 'total' in result ? result.total : result.count;

    if (error) {
      console.error('[audit-logs]', error);
      return NextResponse.json(
        { ok: false, error: { message: '로그 조회에 실패했습니다.' } },
        { status: 500 }
      );
    }

    const rows: AuditRow[] = (logs ?? []).map((log: any) => {
      const member = memberMap.get(log.user_id) ?? { name: '(삭제된 계정)', email: '-', dept: '-' };
      const details = log.details ?? {};

      if (kind === 'access') {
        return {
          일시: formatDateTime(log.created_at),
          구분: '접속',
          직원: member.name,
          이메일: member.email,
          부서: member.dept,
          활동: ACCESS_LABEL[log.action] ?? log.action,
          상세: `IP ${log.ip_address ?? '-'}${log.user_agent ? ` / ${String(log.user_agent).slice(0, 80)}` : ''}`,
          모델: '',
          입력토큰: '',
          출력토큰: '',
          '비용(원)': '',
        };
      }

      if (kind === 'security') {
        return {
          일시: formatDateTime(log.created_at),
          구분: '보안',
          직원: member.name,
          이메일: member.email,
          부서: member.dept,
          활동: SECURITY_EVENT_LABELS[log.event_type] ?? log.event_type,
          // 대상·사유·전후 값까지(2026-11-18) — 대상 이름은 관리 범위 안 직원만
          상세: [
            `심각도 ${SECURITY_SEVERITY_LABELS[log.severity] ?? log.severity}`,
            ...securityDetailParts(details, (id) => memberMap.get(id)?.name ?? null),
          ].join(' / '),
          모델: '',
          입력토큰: '',
          출력토큰: '',
          '비용(원)': '',
        };
      }

      return {
        일시: formatDateTime(log.created_at),
        구분: '사용',
        직원: member.name,
        이메일: member.email,
        부서: member.dept,
        활동: ACTION_LABEL[log.action] ?? log.action,
        // 질문 원문은 기본적으로 가린다(D1). 템플릿명·비서명 같은 식별자는
        // 개인의 발화가 아니므로 그대로 둔다.
        상세: details.query
          ? revealQuery
            ? String(details.query)
            : maskQuery(String(details.query))
          : (details.template_name ?? details.name ?? ''),
        모델: details.model ?? '',
        입력토큰: details.input_tokens ?? '',
        출력토큰: details.output_tokens ?? '',
        '비용(원)': details.cost_krw != null ? Math.round(details.cost_krw) : '',
      };
    });

    if (isExport) {
      // 파일 이름의 기간도 한국 날짜로(2026-12-14 — UTC로 자르면 시작일이 하루 앞으로 찍혔다)
      const period = `${kstDay(from)}_${kstDay(to)}`;
      const filename = `사용내역_${kind === 'security' ? '보안' : kind === 'access' ? '접속' : '사용'}_${period}.csv`;

      // Excel이 한글을 깨뜨리지 않도록 UTF-8 BOM을 붙인다
      const body = '﻿' + toCsv(rows);

      return new NextResponse(body, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // 요약 — 감사 보고에 함께 쓰인다
    const totalCostKrw =
      kind === 'usage'
        ? usdToKrw(sumCostUsd((logs ?? []).map((l: any) => ({ details: l.details }))))
        : 0;

    return NextResponse.json({
      ok: true,
      data: rows,
      meta: {
        total: count ?? rows.length,
        page,
        pageSize: DEFAULT_PAGE_SIZE,
        from: from.toISOString(),
        to: to.toISOString(),
        totalCostKrw,
        truncatedForExport: (count ?? 0) > MAX_EXPORT_ROWS,
      },
    });
  } catch (error) {
    console.error('[audit-logs] 오류:', error);
    return NextResponse.json(
      { ok: false, error: { message: '오류가 발생했습니다.' } },
      { status: 500 }
    );
  }
}
