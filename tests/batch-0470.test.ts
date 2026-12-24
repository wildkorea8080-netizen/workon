import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';

vi.mock('@/lib/config', () => ({ USD_KRW_RATE: 1350 }));

import { suggestForMessage, FOLLOW_UP_EMPTY_MESSAGE, type FollowUpMessageDeps } from '@/lib/follow-up-message';
import { API_ROUTES } from '@/lib/api-route-ids';
import { USAGE_ACTION_LABELS } from '@/lib/usage-summary';

/**
 * 2026-12-24 (A2) — 대화 화면의 '이어 물을 질문 보기'. 마지막 답 아래 단추를 누를 때만 작은 호출 한 번.
 * 대화 주인만, 답과 바로 앞 질문은 DB에서 읽는다(화면에서 글을 받지 않는다). 한도를 먼저 보고 사용 기록을 남긴다.
 */
const actor = { userId: 'u1', departmentId: 'd1', organizationId: 'o1' };
const MSG = '11111111-1111-4111-8111-111111111111';
const usage = { model: 'claude-haiku-4-5', input_tokens: 800, output_tokens: 40 };

function deps(over: Partial<FollowUpMessageDeps> = {}) {
  const d = {
    loadMessage: vi.fn(async () => ({ id: MSG, role: 'assistant', conversation_id: 'c1', content: '국내 출장 일비는 하루 25,000원입니다 [1]', created_at: '2026-12-24T01:00:00Z', source_references: { chunks: [] } })),
    loadConversation: vi.fn(async () => ({ id: 'c1', agent_id: 'a1', department_id: 'd-conv' })),
    loadQuestion: vi.fn(async () => '국내 출장 일비는 얼마인가요?'),
    checkLimit: vi.fn(async () => ({ allowed: true as const })),
    allowedModels: vi.fn(async () => ['claude-sonnet-4-6', 'claude-haiku-4-5']),
    complete: vi.fn(async () => ({ text: '1. 숙박비 상한은 얼마인가요?\n2. 국외 출장 일비는 얼마인가요?', usage, stopReason: 'end_turn' })),
    logUsage: vi.fn(async () => {}),
    ...over,
  };
  return d as typeof d & FollowUpMessageDeps;
}

describe('suggestForMessage', () => {
  it('질문과 답을 DB에서 읽어 가장 싼 허용 모델로 묻고, 사용 기록을 남긴다', async () => {
    const d = deps();
    const out = await suggestForMessage(actor, MSG, d);
    expect(out).toEqual({ ok: true, questions: ['숙박비 상한은 얼마인가요?', '국외 출장 일비는 얼마인가요?'] });
    expect(d.loadConversation).toHaveBeenCalledWith('c1', 'u1');
    expect(d.loadQuestion).toHaveBeenCalledWith('c1', '2026-12-24T01:00:00Z');
    const req = (d.complete as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(req.model).toBe('claude-haiku-4-5');
    expect(JSON.stringify(req.messages)).toContain('25,000원');
    expect(d.logUsage).toHaveBeenCalledWith(usage, { departmentId: 'd-conv', userId: 'u1', agentId: 'a1', conversationId: 'c1', messageId: MSG });
  });
  it('남의 대화·없는 메시지는 같은 404 — 모델을 부르지 않는다', async () => {
    for (const d of [deps({ loadMessage: vi.fn(async () => null) }), deps({ loadConversation: vi.fn(async () => null) })]) {
      expect(await suggestForMessage(actor, MSG, d)).toMatchObject({ ok: false, status: 404 });
      expect(d.complete).not.toHaveBeenCalled();
    }
  });
  it('사용자 메시지·입력형 앱 결과·빈 답·질문 없음은 400', async () => {
    const msg = (over: Record<string, unknown>) => vi.fn(async () => ({ id: MSG, role: 'assistant', conversation_id: 'c1', content: '답', created_at: 't', source_references: {}, ...over }));
    expect(await suggestForMessage(actor, MSG, deps({ loadMessage: msg({ role: 'user' }) }))).toMatchObject({ ok: false, status: 400 });
    expect(await suggestForMessage(actor, MSG, deps({ loadMessage: msg({ source_references: { app_steps: [] } }) }))).toMatchObject({ ok: false, status: 400 });
    expect(await suggestForMessage(actor, MSG, deps({ loadMessage: msg({ source_references: { app_inputs: {} } }) }))).toMatchObject({ ok: false, status: 400 });
    expect(await suggestForMessage(actor, MSG, deps({ loadMessage: msg({ content: '   ' }) }))).toMatchObject({ ok: false, status: 400 });
    expect(await suggestForMessage(actor, MSG, deps({ loadQuestion: vi.fn(async () => null) }))).toMatchObject({ ok: false, status: 400 });
  });
  it('한도를 먼저 본다 — 넘었으면 429와 한도 문구, 모델을 부르지 않는다', async () => {
    const d = deps({ checkLimit: vi.fn(async () => ({ allowed: false as const, message: '이번 달 한도를 모두 썼습니다.' })) });
    expect(await suggestForMessage(actor, MSG, d)).toEqual({ ok: false, status: 429, message: '이번 달 한도를 모두 썼습니다.' });
    expect(d.checkLimit).toHaveBeenCalledWith('d-conv', 'u1');
    expect(d.complete).not.toHaveBeenCalled();
  });
  it("모델이 '없음'이라 하면 빈 목록 — 쓴 토큰은 기록한다", async () => {
    const d = deps({ complete: vi.fn(async () => ({ text: '없음', usage, stopReason: 'end_turn' })) });
    expect(await suggestForMessage(actor, MSG, d)).toEqual({ ok: true, questions: [] });
    expect(d.logUsage).toHaveBeenCalledTimes(1);
  });
  it('읽기·모델 실패는 던진다(라우트가 실패로 답한다 — 성공처럼 답하지 않음)', async () => {
    await expect(suggestForMessage(actor, MSG, deps({ loadMessage: vi.fn(async () => { throw new Error('db'); }) }))).rejects.toThrow();
    await expect(suggestForMessage(actor, MSG, deps({ complete: vi.fn(async () => { throw new Error('529'); }) }))).rejects.toThrow();
  });
});

describe('라우트·화면·이름표', () => {
  const route = readFileSync('src/app/api/messages/[id]/follow-ups/route.ts', 'utf8');
  it('로그인·소속을 보고, 읽기 실패는 503·모델 실패는 502', () => {
    expect(route).toContain('getServerAuthSession');
    expect(route).toContain('actorScopeOr503');
    expect(route).toMatch(/401/);
    expect(route).toMatch(/503/);
    expect(route).toContain("action: 'follow_up_suggest'");
    expect(route).toContain('checkTokenLimit');
    expect(route).toContain(".eq('user_id', userId)");
  });
  it('주소 목록과 사용 기록 이름표 세 곳', () => {
    expect(API_ROUTES).toContain('messages/[id]/follow-ups');
    expect(USAGE_ACTION_LABELS.follow_up_suggest).toBe('이어 물을 질문 제안(AI)');
    for (const f of ['src/components/admin/StatsDashboard.tsx', 'src/app/api/admin/audit-logs/route.ts']) {
      expect(readFileSync(f, 'utf8')).toContain("follow_up_suggest: '이어 물을 질문 제안(AI)'");
    }
  });
  it('대화 화면: 마지막 답 아래 단추 — 누르는 동안 막고, 빈 목록이면 알리고, 누르면 입력창에만 넣는다', () => {
    const screen = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
    expect(screen).toContain('FOLLOW_UP_BUTTON_LABEL');
    expect(readFileSync('src/lib/follow-up-spec.ts', 'utf8')).toContain("FOLLOW_UP_BUTTON_LABEL = '이어 물을 질문 보기'");
    expect(readFileSync('src/lib/follow-up-spec.ts', 'utf8')).not.toMatch(/^\s*import\s/m);
    expect(screen).toMatch(/followUpFlight\.running !== null/);
    expect(screen).toMatch(/onPick=\{\(q\) => \{ setInputMessage\(/);
    expect(screen).toContain('/follow-ups');
    expect(screen).toContain('FollowUpChips');
    expect(screen).toContain('FOLLOW_UP_EMPTY_MESSAGE');
    expect(FOLLOW_UP_EMPTY_MESSAGE).toBe('이어 물을 질문을 만들지 못했습니다.');
  });
});

// 전체 검토(2026-12-24)에서 찾은 것
describe('검토에서 찾은 것', () => {
  const screen = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('실패하거나 빈 목록이면 단추가 남아 다시 누를 수 있다 — 질문이 있을 때만 숨긴다', () => {
    expect(screen).toMatch(/!\(followUps\?\.messageId === msg\.savedId && followUps\.questions\.length > 0\)/);
  });
  it('적어 둔 글을 덮지 않는다 — 두 화면 모두 fillFollowUp으로', async () => {
    const { fillFollowUp } = await import('@/lib/follow-up-spec');
    expect(fillFollowUp('', '숙박비는요?')).toBe('숙박비는요?');
    expect(fillFollowUp('   ', '숙박비는요?')).toBe('숙박비는요?');
    expect(fillFollowUp('쓰던 글', '숙박비는요?')).toBe('쓰던 글\n숙박비는요?');
    expect(screen).toContain('fillFollowUp(');
    expect(readFileSync('src/components/staff-ask/StaffAskChat.tsx', 'utf8')).toContain('fillFollowUp(');
  });
  it('질문 글에서 첨부 표시 줄을 떼고 보낸다 — 첨부만 보낸 질문은 400', () => {
    const route = readFileSync('src/app/api/messages/[id]/follow-ups/route.ts', 'utf8');
    expect(route).toContain('questionText(');
  });
});
