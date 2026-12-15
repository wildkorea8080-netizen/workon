// src/lib/staff-ask/spec.ts
// 직원 바로 묻기 링크(2026-12-15, 0143) — 상한·열쇠 꼴·고를 수 있는 비서·관리자 설정 검사·안내 글.
// 잎 파일(화면·라우트·엔진이 함께 쓴다, 아무것도 가져오지 않음). 설계 docs/superpowers/specs/2026-12-15-staff-ask-link-design.md

export const STAFF_ASK_QUESTION_MAX = 2000;
export const STAFF_ASK_ANSWER_MAX_TOKENS = 2400;
export const STAFF_ASK_AGENTS_MAX = 10;
export const STAFF_ASK_DAILY_CAP = { min: 1, max: 20000, default: 1000 } as const;
export const STAFF_ASK_LOG_DAYS = 30;
/** 열쇠는 이 머리글로만 받는다 — 주소 경로·쿼리에 싣지 않는다(조각 `#k=`에서 화면이 읽어 보냄) */
export const STAFF_KEY_HEADER = 'x-staff-key';
export const STAFF_ASK_DEFAULT_AGENT_NAME = '기관 규정 안내 비서';
/** 화면 아래 한 줄 */
export const STAFF_ASK_DEVICE_NOTICE = '대화는 이 PC 브라우저에만 저장됩니다 — 여럿이 쓰는 PC면 다 쓴 뒤 지워 주세요.';
/** 끊긴 답 끝에 다는 안내 */
export const STAFF_ASK_CUT_NOTICE = '(답이 길어 여기서 끊겼습니다 — 궁금한 점을 나눠 다시 물어 주세요.)';

export const STAFF_ASK_MESSAGES = {
  badQuestion: `질문을 ${STAFF_ASK_QUESTION_MAX}자 이내로 적어 주세요.`,
  badKey: '링크가 맞지 않거나 바뀌었습니다. 그룹웨어 메뉴의 링크로 다시 들어와 주세요.',
  closed: '지금은 이 기관의 직원 바로 묻기를 운영하지 않습니다.',
  ipBlocked: '허용된 사무실 네트워크에서만 쓸 수 있습니다.',
  budget: '이 기관의 AI 사용 한도를 모두 써서 지금은 답할 수 없습니다. 기관 관리자에게 문의해 주세요.',
  capped: '오늘 질문할 수 있는 횟수가 모두 찼습니다. 내일 다시 이용해 주세요.',
  rejected: '주민등록번호 같은 개인정보나 쓸 수 없는 말이 들어 있어 답하지 않았습니다. 빼고 다시 물어 주세요.',
  unavailable: '지금 답하지 못했습니다. 잠시 뒤 다시 물어 주세요.',
  noAgent: '쓸 수 있는 비서가 없습니다. 기관 관리자에게 문의해 주세요.',
  agentNotFound: '고른 비서를 지금 쓸 수 없습니다. 화면을 새로 고쳐 주세요.',
  docNotFound: '문서를 찾을 수 없습니다.',
} as const;

/** 열쇠 꼴 — 32바이트 base64url(43자) */
export function isStaffKey(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
}

/** 직원 창 비서에게 붙이는 지시 — 비서 지시문 뒤에 붙는다 */
/** 고른 비서에 읽힌 규정 파일이 없을 때 관리자 화면 안내(2026-12-15) */
export const STAFF_ASK_NO_DOCS_WARNING = "읽힌 규정 파일이 없어 직원 질문에 '문서에서 찾지 못했습니다'로만 답합니다 — '비서 관리'에서 이 비서에 규정 파일을 올려 주세요.";

export function staffAskGuide(orgName: string): string {
  return [
    `[직원 바로 묻기] 지금은 ${orgName} 직원이 업무 중에 묻는 질문에 답합니다.`,
    '- 참고 자료(이 기관 문서)에 있는 내용만 답하세요. 자료에 없으면 지어내지 말고 "문서에서 찾지 못했습니다"라고 답하세요',
    '- 근거로 쓴 문장 끝에 참고 자료의 번호를 [1]처럼 붙이고, 규정 이름과 조문·쪽을 함께 밝히세요',
    '- 결론(가능·불가·절차)을 먼저 쓰고, 해석이 갈리면 담당 부서에 확인하라고 안내하세요',
  ].join('\n');
}

export type StaffAgentRow = {
  id: string;
  organization_id: string | null;
  tier: string | null;
  visibility: string | null;
  is_active: boolean | null;
  is_published: boolean | null;
  deleted_at: string | null;
  agent_type: string | null;
  app_definition: unknown;
  capabilities: unknown;
};

/** 직원 창에 고를 수 있는 비서 — 이 기관의 공식·기관 전체 공개·켜짐·노출·대화형·문서 찾기 켜짐 */
export function isStaffAgentChoice(a: StaffAgentRow | null, orgId: string): a is StaffAgentRow {
  if (!a || a.organization_id !== orgId) return false;
  if (a.tier !== 'official' || a.visibility !== 'organization') return false;
  if (a.is_active !== true || a.is_published !== true || a.deleted_at) return false;
  if ((a.agent_type ?? 'chat') !== 'chat' || (a.app_definition !== null && a.app_definition !== undefined)) return false;
  const caps = a.capabilities;
  return !!caps && typeof caps === 'object' && !Array.isArray(caps) && 'doc_search' in caps;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StaffSettingsInput = { enabled: boolean; reason: string | null; agentIds: string[]; dailyCap: number };

/** 관리자 설정 검사 — 다듬은 값 또는 까닭 글 */
export function parseStaffSettings(raw: Record<string, unknown>): { ok: true; value: StaffSettingsInput } | { ok: false; message: string } {
  if (typeof raw.enabled !== 'boolean') return { ok: false, message: '켜기 여부를 확인해 주세요.' };
  let reason: string | null = null;
  if (raw.reason !== undefined && raw.reason !== null && raw.reason !== '') {
    if (typeof raw.reason !== 'string') return { ok: false, message: '사유를 글로 적어 주세요.' };
    const s = raw.reason.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length > 300) return { ok: false, message: '사유는 300자 이내로 적어 주세요.' };
    reason = s || null;
  }
  if (raw.enabled && !reason) return { ok: false, message: '켜는 사유를 300자 이내로 적어 주세요.' };
  const list = raw.agentIds ?? [];
  if (!Array.isArray(list)) return { ok: false, message: '비서를 목록으로 보내 주세요.' };
  const agentIds: string[] = [];
  for (const id of list as unknown[]) {
    if (typeof id !== 'string' || !UUID.test(id)) return { ok: false, message: '비서 선택이 올바르지 않습니다.' };
    const v = id.toLowerCase();
    if (!agentIds.includes(v)) agentIds.push(v);
  }
  if (agentIds.length > STAFF_ASK_AGENTS_MAX) return { ok: false, message: `비서는 ${STAFF_ASK_AGENTS_MAX}개까지 고를 수 있습니다.` };
  if (raw.enabled && agentIds.length === 0) return { ok: false, message: '직원이 쓸 비서를 하나 이상 골라 주세요.' };
  const cap = raw.dailyCap ?? STAFF_ASK_DAILY_CAP.default;
  if (typeof cap !== 'number' || !Number.isInteger(cap) || cap < STAFF_ASK_DAILY_CAP.min || cap > STAFF_ASK_DAILY_CAP.max) {
    return { ok: false, message: `하루 질문 수는 ${STAFF_ASK_DAILY_CAP.min}~${STAFF_ASK_DAILY_CAP.max.toLocaleString('ko-KR')} 사이로 정해 주세요.` };
  }
  return { ok: true, value: { enabled: raw.enabled, reason, agentIds, dailyCap: cap } };
}
