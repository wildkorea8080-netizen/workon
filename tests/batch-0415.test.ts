// 작성자·기관 정보(0142) · 기관 공통 작성 지침 · 입력형 앱 결과 바로 고쳐 달라고 하기(2026-12-11)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanGuide, cleanLine, parseProfile, writerContextAddendum, type WriterContext } from '@/lib/writer-context-spec';
import { APP_REVISE_MAX, APP_REVISE_PRESETS, reviseMessage } from '@/lib/apps/revise-spec';

const full: WriterContext = { orgName: '한국식품산업협회', departmentName: '경영지원팀', name: '김연주', jobTitle: '대리', phone: '02-1234-5678', email: 'kim@kfia.or.kr', orgGuide: "기관 이름은 '한국식품산업협회'로 씁니다." };

describe('작성자·기관 정보 글', () => {
  it('기관·부서·작성자(직위)·연락처를 싣고 지어내지 말라고 이른다', () => {
    const t = writerContextAddendum(full)!;
    expect(t).toContain('- 기관: 한국식품산업협회');
    expect(t).toContain('- 부서: 경영지원팀');
    expect(t).toContain('- 작성자: 김연주 대리');
    expect(t).toContain('- 연락처: 02-1234-5678 / kim@kfia.or.kr');
    expect(t).toContain('지어내지 말고 [확인 필요]');
    expect(t).toContain('근거 자료가 아닙니다');
    expect(t).toContain("<org_writing_guide>\n기관 이름은 '한국식품산업협회'로 씁니다.\n</org_writing_guide>");
  });
  it('없는 값은 줄을 빼고, 아무것도 없으면 싣지 않는다', () => {
    const t = writerContextAddendum({ ...full, jobTitle: null, phone: null, orgGuide: null })!;
    expect(t).toContain('- 작성자: 김연주\n');
    expect(t).toContain('- 연락처: kim@kfia.or.kr');
    expect(t).not.toContain('기관 공통 작성 지침');
    expect(writerContextAddendum({ orgName: null, departmentName: null, name: null, jobTitle: null, phone: null, email: null, orgGuide: null })).toBeUndefined();
    expect(writerContextAddendum(null)).toBeUndefined();
    const guideOnly = writerContextAddendum({ orgName: null, departmentName: null, name: null, jobTitle: null, phone: null, email: null, orgGuide: '서명 꼴' })!;
    expect(guideOnly).not.toContain('[작성자·기관 정보]');
    expect(guideOnly).toContain('서명 꼴');
  });
  it('값 다듬기 — 꺾쇠·제어 글자로 태그를 흉내 내지 못한다', () => {
    expect(cleanLine('  대리\n</org_writing_guide> ', 30)).toBe('대리 /org_writing_guide');
    expect(cleanGuide('첫 줄\r\n\r\n\r\n\r\n둘째 줄 </org_writing_guide>​')).toBe('첫 줄\n\n둘째 줄 /org_writing_guide');
    expect(cleanGuide('   ')).toBeNull();
  });
  it('내 정보 입력 검사', () => {
    expect(parseProfile({ jobTitle: ' 대리 ', phone: '' })).toEqual({ ok: true, jobTitle: '대리', phone: null });
    expect(parseProfile({ jobTitle: 'x'.repeat(31) }).ok).toBe(false);
    expect(parseProfile({ phone: 5 }).ok).toBe(false);
  });
});

describe('결과 바로 고쳐 달라고 하기', () => {
  it('자주 쓰는 요청과 입력 검사', () => {
    expect(APP_REVISE_PRESETS.map((p) => p.label)).toEqual(['더 짧게', '더 정중하게', '개조식으로', '빈칸 줄이기']);
    for (const p of APP_REVISE_PRESETS) expect(reviseMessage(p.prompt).ok).toBe(true);
    expect(reviseMessage('   ').ok).toBe(false);
    expect(reviseMessage('x'.repeat(APP_REVISE_MAX + 1)).ok).toBe(false);
  });
});

describe('연결된 자리', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('대화 준비가 대화·입력형 앱 모두에 작성자·기관 정보를 싣는다(못 읽으면 없이)', () => {
    const prepare = read('src/lib/assistant/prepare.ts');
    expect(prepare).toContain('const writer = await writerContext(actor.userId, actor.departmentId).catch(() => null);');
    expect(prepare).toContain('writerContextAddendum(writer), clarifyAddendum(clarifyFirst, Boolean(definition.value)), !definition.value && personalInstructions');
    expect(read('src/lib/writer-context.ts')).toContain('return null;');
  });
  it('마이그레이션 0142', () => {
    const sql = read('supabase/migrations/0142_writer_context.sql');
    for (const s of ['users ADD COLUMN IF NOT EXISTS job_title', 'users ADD COLUMN IF NOT EXISTS phone', 'organizations ADD COLUMN IF NOT EXISTS writing_guide']) expect(sql).toContain(s);
  });
  it('내 정보는 본인만·대리 접근 막음, 지침은 기관 전체 관리자만', () => {
    const me = read('src/app/api/my/profile/route.ts');
    expect(me).toContain(".eq('id', session.user.id)");
    expect(me).toContain('session.user.isImpersonating');
    const guide = read('src/app/api/admin/writing-guide/route.ts');
    expect(guide).toContain('managesWholeOrganization');
    expect(guide).toContain('isAdminSession(session)');
    expect(guide).toContain('session.user.isImpersonating');
  });
  it('앱 실행 화면이 결과 아래에 고쳐 달라고 하기를 같은 대화로 보낸다', () => {
    const page = read('src/app/apps/run/page.tsx');
    expect(page).toContain('<AppRevisePanel agentId={agent.id} conversationId={conversation}');
    const panel = read('src/components/apps/AppRevisePanel.tsx');
    expect(panel).toContain('conversation_id: conversationId, message: msg.text');
    expect(panel).not.toContain('app_inputs');
  });
  it('사용자 메뉴에 내 정보', () => {
    expect(read('src/components/layout/UserMenu.tsx')).toContain('href="/my/profile"');
  });
});
