// tests/batch-0382.test.ts
// 기본 세트의 파일 능력(2026-12-04, 운영 핵심 흐름 점검에서 찾음) — 파일 필수 기본 앱 셋(문서로 FAQ 만들기·계약서 조항 검토·
// 개인정보 가리기 점검)이 파일 받아 읽기 없이 깔려 모든 실행이 '이 비서는 파일을 받지 않습니다'(400)였고, 파일·표를 다루는
// 기본 비서에도 파일 받아 읽기·표 합치기가 없어 운영에서 대화에 엑셀을 붙여 합계를 낼 기본 비서가 하나도 없었다
import { describe, expect, it } from 'vitest';
import { presetsForOrganizationType } from '@/lib/agent-presets';
import { activeCapabilities, effectiveCapabilities } from '@/lib/capabilities';
import { attachmentRequestError } from '@/lib/assistant/attachments';
import { mergePresetCapabilities, presetCapabilities } from '@/lib/install-presets';
import { isInputOnlyRun } from '@/lib/apps/resume';

const ALL_PRESETS = presetsForOrganizationType('지방공기업');
const byName = (name: string) => {
  const p = ALL_PRESETS.find((x) => x.name === name);
  if (!p) throw new Error(name);
  return p;
};
const ID = '00000000-0000-4000-8000-000000000001';
const acceptsFiles = (caps: unknown) =>
  attachmentRequestError([ID], activeCapabilities(effectiveCapabilities(caps, { tier: 'official', scope: { publicDataConnectors: new Set() }, knownConnectorIds: [] }))) === null;

describe('파일을 받는 기본 앱', () => {
  const fileApps = ALL_PRESETS.filter((p) => p.appDefinition?.attachments);
  it('셋 모두 파일 받아 읽기가 켜져 실행이 첨부를 받는다', () => {
    expect(fileApps.map((p) => p.name).sort()).toEqual(['개인정보 가리기 점검', '계약서 조항 검토', '문서로 FAQ 만들기'].sort());
    for (const p of fileApps) {
      expect(presetCapabilities(p)).toEqual({ file_read: {} });
      expect(acceptsFiles(presetCapabilities(p))).toBe(true);
    }
  });
  it('갱신도 켜기만 한다(이미 깔린 앱에 더함, 사진 읽기는 더하지 않음)', () => {
    for (const p of fileApps) expect(mergePresetCapabilities({}, p)).toEqual({ file_read: {} });
  });
  it('파일을 받지 않는 앱은 그대로 비어 이어 실행 대상', () => {
    for (const p of ALL_PRESETS.filter((x) => x.appDefinition && !x.appDefinition.attachments && !x.connectors)) {
      expect(presetCapabilities(p)).toEqual({});
      expect(isInputOnlyRun(Object.keys(presetCapabilities(p)), 0)).toBe(true);
    }
  });
});

describe('파일·표를 다루는 기본 비서', () => {
  it('문서 요약·엑셀 수식·표 정리 비서는 파일 받아 읽기·표 합치기', () => {
    for (const name of ['문서 요약 비서', '엑셀 수식 비서', '표 정리 비서']) {
      const caps = presetCapabilities(byName(name));
      expect(caps).toEqual({ image: {}, file_read: {}, table_merge: {} });
      expect(acceptsFiles(caps)).toBe(true);
    }
  });
  it('갱신은 켜기만 하고 관리자가 켠 다른 능력은 둔다', () => {
    expect(mergePresetCapabilities({ doc_search: {} }, byName('표 정리 비서'))).toEqual({ doc_search: {}, image: {}, file_read: {}, table_merge: {} });
  });
  it('다른 비서는 바뀌지 않는다', () => {
    expect(presetCapabilities(byName('공문 초안 작성 비서'))).toEqual({ image: {} });
  });
});

describe('작업실 올릴 자료의 처음 칸', () => {
  it('첫 필수 파일 입력을 고른다(보고서: 작년 파일이 아니라 근거 자료)', async () => {
    const { defaultFileSetKey } = await import('@/components/work/file-set-helpers');
    expect(defaultFileSetKey([{ key: 'prior', required: false }, { key: 'sourceFiles', required: true }])).toBe('sourceFiles');
    expect(defaultFileSetKey([{ key: 'a', required: false }, { key: 'b', required: false }])).toBe('a');
    expect(defaultFileSetKey([])).toBe('');
  });
});
