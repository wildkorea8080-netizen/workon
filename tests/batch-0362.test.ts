// tests/batch-0362.test.ts
// 끊긴 답 불러오기(2026-11-30) — 'done' 없이 끊긴 답을 알리고, 저장되면 불러온다
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { cutTarget, hasSavedAnswer, STREAM_CUT_MAX_CHECKS, STREAM_CUT_POLL_MS } from '@/lib/stream-cut';

const meta = { conversationId: 'c1', messageId: 'm1' };

describe('끊긴 것인지', () => {
  it("'done'·'error' 없이 끝났고 id를 알면 끊김", () => {
    expect(cutTarget({ done: false, error: false }, meta)).toEqual(meta);
  });
  it('다 받았거나 오류를 받았으면 끊김이 아니다', () => {
    expect(cutTarget({ done: true, error: false }, meta)).toBeNull();
    expect(cutTarget({ done: false, error: true }, meta)).toBeNull();
  });
  it('서버가 대화·답 id를 알려 주지 않았으면 기다리지 않는다', () => {
    expect(cutTarget({ done: false, error: false }, { conversationId: 'c1', messageId: null })).toBeNull();
    expect(cutTarget({ done: false, error: false }, { conversationId: null, messageId: 'm1' })).toBeNull();
  });
  it('대화 함수 한도(300초)보다 조금 오래 본다', () => {
    expect(STREAM_CUT_POLL_MS * STREAM_CUT_MAX_CHECKS).toBeGreaterThan(300_000);
    expect(STREAM_CUT_POLL_MS * STREAM_CUT_MAX_CHECKS).toBeLessThan(600_000);
  });
});

describe('저장된 답', () => {
  it('그 id의 답 메시지가 있을 때만', () => {
    expect(hasSavedAnswer([{ id: 'u1', role: 'user' }, { id: 'm1', role: 'assistant' }], 'm1')).toBe(true);
    expect(hasSavedAnswer([{ id: 'm1', role: 'user' }], 'm1')).toBe(false);
    expect(hasSavedAnswer([{ id: 'm2', role: 'assistant' }, null], 'm1')).toBe(false);
    expect(hasSavedAnswer(undefined, 'm1')).toBe(false);
  });
});

describe('대화 화면', () => {
  const src = readFileSync('src/components/chat/ChatInterface.tsx', 'utf8');
  it('읽기가 끝났을 때·던졌을 때 모두 끊김을 본다', () => {
    expect(src.match(/cutTarget\(\{ done: finishedOk, error: gotError \}/g)?.length).toBe(2);
    expect(src).toMatch(/name === 'error'\) \{\s*gotError = true;/);
    expect(src).toMatch(/if \(typeof payload\.message_id === 'string'\) metaMessage = payload\.message_id;/);
  });
  it('저장되면 대화를 다시 읽고, 다른 대화로 가면 그만둔다', () => {
    expect(src).toMatch(/hasSavedAnswer\(loaded\.data\.messages, streamCut\.messageId\)\) \{\s*prevConvIdRef\.current = null;\s*setConvReload/);
    expect(src).toMatch(/if \(conversationId !== streamCut\.conversationId\) \{ setStreamCut\(null\); return; \}/);
    expect(src).toMatch(/return \(\) => \{ active = false; clearTimeout\(timer\); \};/);
  });
  it('새로 보내면 앞의 기다림을 그만둔다', () => {
    expect(src).toMatch(/setStopError\(null\);\s*setStreamCut\(null\);/);
  });
});
