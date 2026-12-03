import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { saveAgentSettings } from '@/lib/agent-store';
import type { CapabilitySettings } from '@/lib/capabilities/settings';
import {
  presetsForOrganizationType,
  PRESET_CATEGORIES,
  type AgentPreset,
} from '@/lib/agent-presets';

/**
 * 기관에 기본 비서 세트를 설치한다 (P3-2).
 *
 * 새 기관이 빈 화면에서 시작하면 무엇부터 해야 할지 알 수 없다. 웍스AI가
 * 조직 유형 선택만으로 비서 8종을 깔아 주는 것과 같은 자리다.
 *
 * 여러 번 불러도 안전하다 — 같은 이름의 비서가 있으면 건너뛴다.
 * 기관을 만들다 중간에 실패해 다시 시도하는 경우가 실제로 생긴다.
 */

export interface InstallResult {
  installed: number;
  skipped: number;
  categories: number;
  /** --update로 프롬프트를 갱신한 수 */
  updated: number;
  /** 사람이 손댄 흔적이 있어 건드리지 않은 비서 이름 */
  preserved: string[];
}

export interface InstallOptions {
  /**
   * 이미 있는 비서의 프롬프트를 프리셋으로 갱신할지.
   *
   * 기본값(false)은 건너뛴다. 그런데 그러면 프리셋을 개선해도 이미 만들어진
   * 기관은 옛 프롬프트를 그대로 쓴다 — 실제로 기관 두 곳의 같은 이름 비서가
   * 서로 다른 프롬프트를 갖게 됐다(민원인 답변: 89자 vs 211자).
   *
   * true로 주면 갱신하되, **사람이 손댄 비서는 건드리지 않는다.**
   * 판정은 `updated_by`가 채워져 있는지로 한다 — 관리 화면의 수정·노출 토글이
   * 모두 이 값을 남긴다. 관리자가 기관 사정에 맞춰 고쳐 둔 문구를 덮으면
   * 되돌릴 방법이 없으므로, 애매하면 건드리지 않는 쪽으로 판단한다.
   */
  update?: boolean;
  /** 이 이름의 프리셋만 설치한다(관리자 화면에서 고른 것, 2026-11-07). 없으면 세트 전부 */
  only?: string[];
}

export async function installPresetAgents(
  organizationId: string,
  departmentId: string,
  organizationType: string | null | undefined,
  options: InstallOptions = {}
): Promise<InstallResult> {
  const all = presetsForOrganizationType(organizationType);
  const presets = options.only ? all.filter((p) => options.only!.includes(p.name)) : all;

  // ── 카테고리 ──
  // 관리 화면 드롭다운은 agent_categories를 읽는다. 여기 없으면 비서에 붙은
  // category 값이 선택지로 나오지 않아 관리자가 바꿀 수 없게 된다.
  let categories = 0;
  for (let i = 0; i < PRESET_CATEGORIES.length; i += 1) {
    const { error } = await supabaseAdmin
      .from('agent_categories')
      .insert({ organization_id: organizationId, name: PRESET_CATEGORIES[i], display_order: i });
    // 23505 = 이미 있음. 재시도 상황에서 정상이다.
    if (!error) categories += 1;
    else if (error.code !== '23505') {
      console.warn('[install-presets] 카테고리 추가 실패', PRESET_CATEGORIES[i], error.message);
    }
  }

  // ── 비서 ──
  const orderByCategory = new Map<string, number>();
  let installed = 0;
  let skipped = 0;
  let updated = 0;
  const preserved: string[] = [];

  for (const preset of presets) {
    const order = orderByCategory.get(preset.category) ?? 0;
    orderByCategory.set(preset.category, order + 1);

    const { error } = await supabaseAdmin.from('agents').insert(buildRow(preset, departmentId, order));

    if (!error) {
      installed += 1;
      continue;
    }

    if (error.code !== '23505') {
      // 한 개가 실패해도 나머지는 깐다. 전부 되돌리면 기관이 빈 채로 남는다.
      console.warn('[install-presets] 비서 추가 실패', preset.name, error.message);
      skipped += 1;
      continue;
    }

    // 이미 있는 비서
    if (!options.update) {
      skipped += 1;
      continue;
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from('agents')
      .select('id, updated_by, version, capabilities')
      .eq('organization_id', organizationId)
      .eq('name', preset.name)
      .eq('tier', 'official')
      .is('deleted_at', null)
      .maybeSingle();

    // 못 읽은 것을 '없음'으로 말없이 건너뛰지 않는다(2026-11-22)
    if (existingError) {
      console.warn('[install-presets] 이미 있는 비서를 읽지 못해 갱신을 건너뜀', preset.name, existingError.code);
      skipped += 1;
      continue;
    }
    if (!existing) {
      skipped += 1;
      continue;
    }

    // 사람이 손댄 흔적이 있으면 그대로 둔다. save_agent는 사람의 저장에서
    // updated_by를 채우고 기본 비서 갱신(actor NULL)에서는 비워 둔다.
    if (existing.updated_by) {
      preserved.push(preset.name);
      skipped += 1;
      continue;
    }

    // 갱신 대상은 프리셋이 정의하는 것들뿐이다. 노출 여부·공개 범위·정렬처럼
    // 운영자가 조정하는 값은 건드리지 않는다. 판으로 남긴다.
    const saved = await saveAgentSettings(existing.id, existing.version, presetSettingsPatch(preset, existing.capabilities), null, 'preset_update');

    if (!saved.ok) {
      console.warn('[install-presets] 비서 갱신 실패', preset.name, saved.reason);
      skipped += 1;
    } else {
      updated += 1;
    }
  }

  return { installed, skipped, categories, updated, preserved };
}

/**
 * 갱신할 판 설정 — 프리셋이 정하는 것만(노출 여부·공개 범위·정렬처럼 운영자가 조정하는 값은 아님).
 * 스크립트(`--update`)와 관리자 화면 갱신이 같은 값을 쓴다
 */
export function presetSettingsPatch(preset: AgentPreset, existingCapabilities: unknown) {
  return {
    description: preset.description,
    system_prompt: preset.systemPrompt,
    icon: preset.icon,
    color: preset.color,
    category: preset.category,
    capabilities: mergePresetCapabilities(existingCapabilities, preset),
    ...(preset.appDefinition ? { app_definition: preset.appDefinition } : {}),
  };
}

/**
 * 기본 비서의 능력. 사진 읽기는 모든 대화형 비서에 켠다.
 * 입력형 앱은 사진 읽기를 켜지 않는다 — 입력 글만 쓰는 앱이라야 멈췄을 때 이어 실행된다(사진 능력이 있으면 `isInputOnlyRun`이 거짓).
 * 조회 단계를 쓰는 앱(`connectors`)만 그 커넥터를 공공 데이터 능력으로 켠다(조회 결과가 바뀔 수 있어 이어 실행 대상은 아니다)
 */
export function presetCapabilities(preset: AgentPreset): CapabilitySettings {
  if (preset.appDefinition) {
    return {
      ...(preset.connectors?.length ? { public_data: { connectors: preset.connectors } } : {}),
      // 파일을 받는 앱은 파일 받아 읽기가 켜져야 실행된다(2026-12-04 — 앱 빌더와 같은 규칙, 없으면 모든 실행이 400)
      ...(preset.appDefinition.attachments ? { file_read: {} } : {}),
    };
  }
  return {
    image: {},
    ...(preset.connectors?.length ? { public_data: { connectors: preset.connectors } } : {}),
    // 문서 근거 비서(2026-11-27) — 기관이 올린 문서로 답한다
    ...(preset.docSearch ? { doc_search: {} } : {}),
    // 파일·표를 다루는 비서(2026-12-04) — 대화에 붙인 파일 읽기·표 합치기
    ...(preset.files ? { file_read: {}, table_merge: {} } : {}),
  };
}

/**
 * 갱신할 때의 능력. 프리셋이 정하는 사진 읽기·공공데이터만 맞추고 나머지는 둔다.
 * 0026이 문서가 붙은 기본 비서에 켜 둔 문서 찾기를 통째 교체로 지우면 안 된다.
 */
export function mergePresetCapabilities(existing: unknown, preset: AgentPreset): CapabilitySettings {
  const base: Record<string, unknown> =
    existing && typeof existing === 'object' && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};
  if (preset.appDefinition) {
    if (preset.connectors?.length) base.public_data = { connectors: preset.connectors };
    if (preset.appDefinition.attachments) base.file_read = {};
    return base as CapabilitySettings;
  }
  base.image = {};
  if (preset.connectors?.length) base.public_data = { connectors: preset.connectors };
  else delete base.public_data;
  // 문서 찾기는 켜기만 한다(관리자가 문서를 붙여 켠 것을 끄지 않게)
  if (preset.docSearch) base.doc_search = {};
  // 파일 받아 읽기·표 합치기도 켜기만 한다
  if (preset.files) { base.file_read = {}; base.table_merge = {}; }
  return base as CapabilitySettings;
}

function buildRow(preset: AgentPreset, departmentId: string, order: number) {
  return {
    department_id: departmentId,
    tier: 'official',
    name: preset.name,
    description: preset.description,
    system_prompt: preset.systemPrompt,
    config: {},
    is_active: true,
    // 큐레이션한 세트라 바로 쓸 수 있게 노출한다. 관리자가 직접 만드는 비서는
    // 0019 기본값에 따라 '노출 대기중'에서 시작한다 — 성격이 다르다.
    is_published: true,
    // 범용 비서라 부서를 가릴 이유가 없다. 전 직원이 쓴다.
    visibility: 'organization',
    category: preset.category,
    icon: preset.icon,
    color: preset.color,
    display_order: order,
    agent_type: 'chat',
    owner_id: null,
    capabilities: presetCapabilities(preset),
    ...(preset.appDefinition ? { app_definition: preset.appDefinition } : {}),
  };
}
