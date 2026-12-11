// src/lib/writer-context-spec.ts
// 작성자·기관 정보(2026-12-11, 0142) — AI가 메일·공문에 기관 이름·보내는 사람·연락처·서명을 채우게 시스템 프롬프트에 싣는 글과
// 입력 다듬기. 화면도 읽으므로 아무것도 가져오지 않는다(잎 파일).

export const JOB_TITLE_MAX = 30;
export const PHONE_MAX = 30;
export const WRITING_GUIDE_MAX = 2000;

export type WriterContext = {
  orgName: string | null;
  departmentName: string | null;
  name: string | null;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  /** 기관 전체 관리자가 정한 기관 공통 작성 지침 */
  orgGuide: string | null;
};

/** 한 줄 값 다듬기 — NFC·제어/보이지 않는 글자 빼기·공백 하나로·꺾쇠 빼기(태그 흉내 막기) */
export function cleanLine(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
}

/** 여러 줄 지침 다듬기 — 줄바꿈은 남기고 제어/보이지 않는 글자·꺾쇠를 빼고, 빈 줄은 둘까지 */
export function cleanGuide(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\p{Cf}]/gu, '').replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[<>]/g, '').split('\n').map((l) => l.replace(/[^\S\n]+/g, ' ').trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return s ? s : null;
}

/** 직원 '내 정보' 입력 검사 — 비우면 null(지움) */
export function parseProfile(raw: Record<string, unknown>): { ok: true; jobTitle: string | null; phone: string | null } | { ok: false; message: string } {
  const jt = raw.jobTitle;
  const ph = raw.phone;
  if ((jt !== null && jt !== undefined && typeof jt !== 'string') || (ph !== null && ph !== undefined && typeof ph !== 'string')) return { ok: false, message: '직위·연락처는 글로 보내 주세요.' };
  const jobTitle = cleanLine(jt, 1000);
  const phone = cleanLine(ph, 1000);
  if (jobTitle && jobTitle.length > JOB_TITLE_MAX) return { ok: false, message: `직위는 ${JOB_TITLE_MAX}자까지입니다.` };
  if (phone && phone.length > PHONE_MAX) return { ok: false, message: `연락처는 ${PHONE_MAX}자까지입니다.` };
  return { ok: true, jobTitle, phone };
}

/** 시스템 프롬프트에 붙일 글 — 쓸 값이 하나도 없으면 undefined */
export function writerContextAddendum(c: WriterContext | null | undefined): string | undefined {
  if (!c) return undefined;
  const lines: string[] = [];
  if (c.orgName) lines.push(`- 기관: ${c.orgName}`);
  if (c.departmentName) lines.push(`- 부서: ${c.departmentName}`);
  const who = [c.name, c.jobTitle].filter(Boolean).join(' ');
  if (who) lines.push(`- 작성자: ${who}`);
  const contact = [c.phone, c.email].filter(Boolean).join(' / ');
  if (contact) lines.push(`- 연락처: ${contact}`);
  const parts: string[] = [];
  if (lines.length) {
    parts.push([
      '[작성자·기관 정보]',
      '이 직원이 쓰는 메일·공문·보고서에 기관 이름·보내는 사람·연락처·서명이 필요하면 아래 값을 그대로 쓰세요. 여기 없는 값은 지어내지 말고 [확인 필요]로 남기세요.',
      '이 정보는 질문에 답하는 근거 자료가 아닙니다.',
      ...lines,
    ].join('\n'));
  }
  if (c.orgGuide) {
    parts.push([
      '[기관 공통 작성 지침 — 기관 관리자가 정한 것]',
      '이 기관에서 쓰는 글은 아래 지침을 따르세요. 직원이 이번 요청에서 따로 정한 것이 있으면 그 요청을 따르세요.',
      `<org_writing_guide>\n${c.orgGuide}\n</org_writing_guide>`,
    ].join('\n'));
  }
  return parts.length ? parts.join('\n\n') : undefined;
}
