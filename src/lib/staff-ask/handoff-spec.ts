// src/lib/staff-ask/handoff-spec.ts
// 직원 바로 묻기 — 근거를 못 찾은 질문을 담당자에게 남기기(2026-12-24, 0145). 화면·서버 공용 규칙.
// 화면이 읽으므로 서버 모듈을 가져오지 않는다(개인정보 검사기는 잎 파일).
import { scanPii } from '@/lib/pii-scan';

export const HANDOFF_QUESTION_MAX = 500;
export const HANDOFF_NAME_MAX = 40;
export const HANDOFF_CONTACT_MAX = 100;
/** 기관마다 하루(한국 날)에 받는 수 */
export const HANDOFF_DAILY_CAP = 50;
/** 기관마다 쌓아 둘 수 있는 수 — 넘으면 관리자가 지워야 받는다 */
export const HANDOFF_TOTAL_CAP = 500;
/** 답을 받은 뒤 이 시간 안에만 남길 수 있다 */
export const HANDOFF_WINDOW_HOURS = 24;
/** 관리자 목록이 한 번에 보이는 수 */
export const HANDOFF_LIST_MAX = 200;

export const HANDOFF_BUTTON_LABEL = '담당자에게 질문 남기기';
export const HANDOFF_INTRO = '이 질문을 규정 담당자에게 남깁니다. 답은 이 화면으로 돌아오지 않습니다 — 답이 필요하면 이름과 연락처를 적어 주세요. 남긴 글은 30일 뒤 지워집니다.';
export const HANDOFF_DONE_NOTE = '담당자에게 남겼습니다.';

export const HANDOFF_MESSAGES = {
  badQuestion: `남길 질문을 ${HANDOFF_QUESTION_MAX}자 이내로 적어 주세요.`,
  badName: `이름은 ${HANDOFF_NAME_MAX}자 이내로 적어 주세요.`,
  badContact: `연락처는 ${HANDOFF_CONTACT_MAX}자 이내로 적어 주세요.`,
  personalInfo: '주민등록번호·카드번호처럼 보이는 숫자가 있어 남기지 않았습니다. 그 숫자를 지우고 다시 남겨 주세요.',
  notEligible: '이 답에는 질문을 남길 수 없습니다. 다시 물어본 뒤 남겨 주세요.',
  duplicate: '이 질문은 이미 남겼습니다.',
  capped: '지금은 질문을 더 받지 못합니다. 담당 부서에 직접 문의해 주세요.',
  failed: '질문을 남기지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 한 줄 글 다듬기 — NFC, 제어·보이지 않는 글자 빼기, 공백 하나로 */
function oneLine(v: unknown): string | null {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  // 보이지 않는 글자(\p{Cf})는 없는 것으로 — 띄어쓰기로 바꾸면 그 글자를 끼운 주민등록번호가 검사를 빠져나간다
  return v.normalize('NFC').replace(/\p{Cf}/gu, '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** 질문 글 다듬기 — 줄바꿈은 남기되 빈 줄은 버리고, 줄마다 공백을 하나로 */
function questionText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  return v
    .normalize('NFC')
    .split(/\r?\n/)
    .map((line) => line.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export type HandoffInput = { logId: string; question: string; name: string | null; contact: string | null };

/**
 * 남기기 요청 읽기 — 기록 번호(uuid)·질문(1~500자)·이름·연락처(선택). 주민·외국인등록번호·카드번호 꼴이 있으면 거절한다
 * (휴대전화는 연락처 칸에 적으라는 것이라 막지 않는다). 찾은 값은 안내에 싣지 않는다
 */
export function parseHandoffInput(body: Record<string, unknown>): { ok: true; value: HandoffInput } | { ok: false; message: string } {
  const logId = typeof body.logId === 'string' && UUID.test(body.logId) ? body.logId.toLowerCase() : null;
  if (!logId) return { ok: false, message: HANDOFF_MESSAGES.notEligible };
  const question = questionText(body.question);
  if (!question || question.length > HANDOFF_QUESTION_MAX) return { ok: false, message: HANDOFF_MESSAGES.badQuestion };
  const name = oneLine(body.name);
  if (name === null || name.length > HANDOFF_NAME_MAX) return { ok: false, message: HANDOFF_MESSAGES.badName };
  const contact = oneLine(body.contact);
  if (contact === null || contact.length > HANDOFF_CONTACT_MAX) return { ok: false, message: HANDOFF_MESSAGES.badContact };
  const blocked = scanPii([question, name, contact].join('\n')).some((f) => f.kind === 'resident_number' || f.kind === 'card_number');
  if (blocked) return { ok: false, message: HANDOFF_MESSAGES.personalInfo };
  return { ok: true, value: { logId, question, name: name || null, contact: contact || null } };
}

/** 관리자 목록의 한 줄 */
export type HandoffItem = { id: string; question: string; name: string | null; contact: string | null; agentName: string | null; handled: boolean; createdAt: string };
