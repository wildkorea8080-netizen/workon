// tests/batch-0368.test.ts
// 실패한 답 다시 보내기(2026-11-30) — 붐빔·연결 실패로 실패한 답은 질문을 다시 적지 않고 같은 요청으로 다시 보낸다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { canRetryTurn, retryRequest, RETRY_TURN_LABEL } from '@/lib/chat-retry';

const plain = { isApp: false, hasAttachments: false };

describe('canRetryTurn', () => {
  it('스트림 도중 오류·연결 실패는 다시 보낼 수 있다', () => {
    expect(canRetryTurn({ phase: 'stream_error' }, plain)).toBe(true);
    expect(canRetryTurn({ phase: 'network' }, plain)).toBe(true);
    expect(canRetryTurn({ phase: 'stream_error' }, { isApp: false, hasAttachments: true })).toBe(true);
  });
  it('스트림 전 거절은 서버 쪽(5xx)만, 첨부를 붙인 요청은 빼고', () => {
    expect(canRetryTurn({ phase: 'rejected', status: 503 }, plain)).toBe(true);
    expect(canRetryTurn({ phase: 'rejected', status: 500 }, plain)).toBe(true);
    for (const status of [400, 403, 404, 409, 429]) expect(canRetryTurn({ phase: 'rejected', status }, plain)).toBe(false);
    expect(canRetryTurn({ phase: 'rejected', status: 503 }, { isApp: false, hasAttachments: true })).toBe(false);
  });
  it('입력형 앱은 다시 보내지 않는다(이어 실행 길이 따로)', () => {
    expect(canRetryTurn({ phase: 'stream_error' }, { isApp: true, hasAttachments: false })).toBe(false);
    expect(canRetryTurn({ phase: 'network' }, { isApp: true, hasAttachments: false })).toBe(false);
  });
});

describe('retryRequest', () => {
  const req = { message: 'q', conversationId: null as string | null, attachmentIds: ['a1'], docTags: ['t'] };
  it('스트림 전이면 보낸 그대로', () => {
    expect(retryRequest(req, null)).toBe(req);
  });
  it('스트림이 시작됐으면 서버가 만든 대화로, 첨부는 다시 묶지 않는다', () => {
    expect(retryRequest(req, 'c1')).toEqual({ message: 'q', conversationId: 'c1', attachmentIds: [], docTags: ['t'] });
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('세 실패 길에서 요청을 쥐고, 마지막 실패 말풍선에만 단추를 단다', () => {
    expect(src).toContain("keepFailed({ phase: 'rejected', status: res.status })");
    expect(src).toContain("keepFailed({ phase: 'stream_error' })");
    expect(src).toContain("const retryable = !cut && !gotError && keepFailed({ phase: 'network' });");
    expect(src).toContain('msg.retryable && msg.error && index === messages.length - 1');
    expect(src).toContain('failedRequestRef.current = ok ? { req: retryRequest(req, started ? metaConversation : null), skipDocuments } : null;');
    expect(RETRY_TURN_LABEL).toBe('↻ 다시 보내기');
  });
  it('다시 보내기는 실패 말풍선을 지우고 같은 요청을 보낸다', () => {
    expect(src).toMatch(/const retryFailed = async \(bubbleId: string\) => \{[\s\S]{0,300}setMessages\(prev => prev\.filter\(m => m\.id !== bubbleId\)\);\s*await sendTurn\(failed\.req, \[\], failed\.skipDocuments\);/);
  });
});
