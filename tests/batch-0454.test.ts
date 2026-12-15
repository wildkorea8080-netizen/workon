// 비서당 문서 수 상한(2026-12-15) — 50개가 협회 규정집만으로도 닿고, 개정으로 내려간 지난 판까지 세어 몇 번 개정하면 막혔다.
// 지금 판만 300개까지. 대화 문서 찾기는 지난 판 행이 쌓여 1,000행을 넘어도 끝까지 읽는다.
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { MAX_AGENT_DOCUMENTS } from '@/lib/file-types';

describe('비서당 문서 수', () => {
  it('지금 판 300개까지', () => {
    expect(MAX_AGENT_DOCUMENTS).toBe(300);
  });
  it('상한을 셀 때 지난 판(retired_at 있음)은 빼고, 안내에도 그렇게 밝힌다', () => {
    const src = readFileSync('src/lib/document-upload.ts', 'utf8');
    const block = src.slice(src.indexOf('const { data: existing'), src.indexOf('const perAgent'));
    expect(block).toContain(".is('retired_at', null)");
    expect(src).toContain('개정으로 내려간 지난 판은 세지 않음');
  });
  it('대화 문서 찾기는 비서 문서를 쪽마다 끝까지 읽고, 상한에 닿으면 던진다(덜 읽은 판 사슬로 답하지 않음)', () => {
    const src = readFileSync('src/lib/capabilities/doc-search.ts', 'utf8');
    const body = src.slice(src.indexOf('async documentsOf(agentId)'), src.indexOf('async readOriginal('));
    expect(body).toContain('pagedRows');
    expect(body).toContain('.range(a, b)');
    expect(body).not.toContain('.limit(1000)');
    expect(body).toContain("throw new Error('documents truncated')");
  });
});
