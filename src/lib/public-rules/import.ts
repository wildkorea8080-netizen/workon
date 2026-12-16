// src/lib/public-rules/import.ts
// 공개 규정 가져오기 — 목록에 상태 붙이기·비서 문서함에 넣기. 서버 전용.
//
// 넣기는 화면 올리기와 같은 문서 행을 만든다(저장소 원본 → `documents` 행 → 읽기 걸기). 다른 점:
// - 원본을 서버가 만든다(본문 .txt, 별표·첨부는 법제처 공개 파일).
// - 행 `metadata.source`에 법제처 규정 번호를 남겨 다음에 '이미 넣음/개정됨'을 가른다(마이그레이션 없음).
// - 개정된 규정은 같은 비서의 옛 판을 `replaces_id`로 잇는다 — 새 판이 읽히는 순간 옛 판이 내려간다(0055).
import { MAX_AGENT_DOCUMENTS } from '@/lib/file-types';
import type { AgentAccessInfo } from '@/lib/agent-permissions';
import {
  MAX_RULES_PER_IMPORT, RULE_SOURCE_PROVIDER, fileExtension, orgNameKey, ruleStatus, safeFileName, sourceOf,
  type PublicRule, type PublicRuleKind, type RenderedRule, type RuleSource, type RuleState,
} from './spec';

export interface ImportedDoc {
  id: string;
  agentId: string;
  source: RuleSource;
}

export interface ListedRule extends PublicRule {
  state: RuleState;
}

/** 목록에 상태 — 이 기관에 이미 넣은 공개 규정(지금 판, 본문 파일)과 맞댄다. 비서는 가리지 않는다(어느 비서에든 넣었으면 '이미 넣음') */
export function withStates(rules: PublicRule[], imported: ImportedDoc[]): ListedRule[] {
  const mains = imported.filter((d) => !d.source.file).map((d) => ({ ruleId: d.source.ruleId, seq: d.source.seq }));
  return rules.map((rule) => ({ ...rule, state: ruleStatus(rule, mains) }));
}

export interface ImportActor {
  userId: string;
  departmentId: string;
}

export interface ImportFileInput {
  /** 저장소 경로를 만들 확장자 */
  ext: string;
  fileName: string;
  title: string;
  mimeType: string;
  bytes: Buffer;
  /** 본문 파일은 없음, 별표는 'a1', 첨부는 'b1' */
  fileKey: string;
}

export interface ImportDeps {
  fetchRule(kind: PublicRuleKind, seq: string): Promise<RenderedRule>;
  download(url: string): Promise<{ bytes: Buffer; fileName: string | null }>;
  /** 이 기관에 넣은 공개 규정 문서(지금 판·지우는 중 아님) */
  importedDocs(organizationId: string): Promise<ImportedDoc[]>;
  /** 비서의 지금 판 문서 수 */
  agentDocCount(agentId: string): Promise<number>;
  /** 원본을 저장소에 넣고 문서 행을 만든다 — 문서 id를 돌려준다(실패면 던진다, 원본은 지운다) */
  createDocument(input: {
    actor: ImportActor;
    agentId: string;
    target: AgentAccessInfo;
    file: ImportFileInput;
    source: RuleSource;
    effectiveFrom: string | null;
    replacesId: string | null;
  }): Promise<string>;
  /** 읽기 걸기 — 실패해도 행은 reading으로 남고 문서 화면이 이어 받는다 */
  startReading(documentId: string): Promise<void>;
  now(): number;
}

export type RuleImportStatus = 'imported' | 'already' | 'failed' | 'skipped';

export interface RuleImportResult {
  seq: string;
  title: string;
  status: RuleImportStatus;
  /** 넣은 파일 수(본문 + 별표) */
  files: number;
  /** 넣지 못한 별표 수 */
  filesFailed: number;
  replaced: boolean;
  message?: string;
}

export interface ImportInput {
  organizationId: string;
  kind: PublicRuleKind;
  orgName: string;
  seqs: string[];
  agentId: string;
  target: AgentAccessInfo;
  actor: ImportActor;
  /** 목록에서 본 시행일(일련번호 → YYYY-MM-DD) — 본문 응답에 시행일이 없을 때 쓴다 */
  listEffective?: Record<string, string | null>;
}

/** 이 묶음을 시작한 뒤 이만큼 지나면 남은 규정은 다음 묶음으로(라우트 300초 안) */
export const IMPORT_BUDGET_MS = 200_000;

export function parseSeqs(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_RULES_PER_IMPORT) return null;
  const seqs = [...new Set(raw.map((v) => (typeof v === 'string' ? v.trim() : '')))];
  return seqs.every((s) => /^\d{1,20}$/.test(s)) ? seqs : null;
}

function keyOf(source: Pick<RuleSource, 'ruleId' | 'file'>): string {
  return `${source.ruleId}#${source.file ?? ''}`;
}

/**
 * 고른 규정을 비서에 넣는다 — 규정마다 따로 성공·실패(한 규정이 실패해도 나머지는 넣는다).
 * 비서당 문서 상한(지금 판 MAX_AGENT_DOCUMENTS)을 넘으면 거기서 멈춘다(개정으로 옛 판을 바꾸는 파일도 읽히기 전까지는 자리를 차지한다).
 */
export async function importRules(deps: ImportDeps, input: ImportInput): Promise<RuleImportResult[]> {
  const started = deps.now();
  const wantOrg = orgNameKey(input.orgName);
  const imported = (await deps.importedDocs(input.organizationId)).filter((d) => d.agentId === input.agentId);
  const byKey = new Map<string, ImportedDoc>();
  for (const d of imported) byKey.set(keyOf(d.source), d);
  let room = MAX_AGENT_DOCUMENTS - (await deps.agentDocCount(input.agentId));

  const results: RuleImportResult[] = [];
  for (const seq of input.seqs) {
    const base = { seq, title: '', files: 0, filesFailed: 0, replaced: false };
    if (deps.now() - started > IMPORT_BUDGET_MS) {
      results.push({ ...base, status: 'skipped', message: '시간이 모자라 넣지 않았습니다 — 다시 넣어 주세요.' });
      continue;
    }
    if (room <= 0) {
      results.push({ ...base, status: 'skipped', message: `비서 하나에는 문서를 ${MAX_AGENT_DOCUMENTS}개까지 넣을 수 있습니다.` });
      continue;
    }

    let rule: RenderedRule;
    try {
      rule = await deps.fetchRule(input.kind, seq);
    } catch (error) {
      results.push({ ...base, status: 'failed', message: error instanceof Error ? error.message : '본문을 받지 못했습니다.' });
      continue;
    }
    const row = { ...base, title: rule.title };
    // 고른 기관의 규정이 아니면 넣지 않는다(목록을 거치지 않은 번호)
    if (orgNameKey(rule.org) !== wantOrg) {
      results.push({ ...row, status: 'failed', message: '고른 기관의 규정이 아닙니다.' });
      continue;
    }
    if (rule.abolished) {
      results.push({ ...row, status: 'failed', message: '폐지된 규정이라 넣지 않았습니다.' });
      continue;
    }
    const mainKey = keyOf({ ruleId: rule.ruleId });
    const same = byKey.get(mainKey);
    if (same && same.source.seq === rule.seq) {
      results.push({ ...row, status: 'already' });
      continue;
    }

    // 넣을 파일 — 본문(.txt) 또는 첨부, 그리고 별표
    const effective = rule.effective ?? input.listEffective?.[rule.seq] ?? null;
    const files: { link?: { url: string; title: string }; fileKey: string; text?: string }[] = [];
    if (rule.text) files.push({ fileKey: '', text: rule.text });
    for (const b of rule.bodyFiles) files.push({ fileKey: `b${b.no}`, link: { url: b.url, title: b.title } });
    for (const a of rule.appendices) files.push({ fileKey: `a${a.no || a.title}`, link: { url: a.url, title: a.title } });

    let done = 0;
    let failed = 0;
    let replaced = false;
    let lastError = '';
    for (const f of files) {
      if (room <= 0) {
        failed++;
        lastError = `비서 문서 상한(${MAX_AGENT_DOCUMENTS}개)에 닿았습니다.`;
        continue;
      }
      let file: ImportFileInput;
      if (f.text !== undefined) {
        file = { ext: 'txt', fileName: safeFileName(rule.title, 'txt'), title: rule.title, mimeType: 'text/plain', bytes: Buffer.from(f.text, 'utf8'), fileKey: '' };
      } else {
        try {
          const got = await deps.download(f.link!.url);
          const ext = fileExtension(got.fileName ?? '');
          if (!ext) {
            failed++;
            lastError = '받을 수 없는 형식의 별표가 있습니다.';
            continue;
          }
          const title = `${rule.title} ${f.link!.title}`.trim();
          file = { ext, fileName: safeFileName(title, ext), title, mimeType: '', bytes: got.bytes, fileKey: f.fileKey };
        } catch (error) {
          failed++;
          lastError = error instanceof Error ? error.message : '별표를 받지 못했습니다.';
          continue;
        }
      }
      const source: RuleSource = {
        provider: RULE_SOURCE_PROVIDER, target: input.kind, ruleId: rule.ruleId, seq: rule.seq, effective,
        ...(file.fileKey ? { file: file.fileKey } : {}),
      };
      const old = byKey.get(keyOf(source));
      const replacesId = old && old.source.seq !== rule.seq ? old.id : null;
      try {
        const id = await deps.createDocument({
          actor: input.actor, agentId: input.agentId, target: input.target, file, source, effectiveFrom: effective, replacesId,
        });
        done++;
        room--;
        if (replacesId) replaced = true;
        byKey.set(keyOf(source), { id, agentId: input.agentId, source });
        await deps.startReading(id).catch(() => {});
      } catch (error) {
        failed++;
        lastError = error instanceof Error ? error.message : '문서를 만들지 못했습니다.';
      }
    }

    if (done === 0) {
      results.push({ ...row, status: 'failed', files: 0, filesFailed: failed, message: lastError || '넣을 파일이 없습니다.' });
    } else {
      results.push({ ...row, status: 'imported', files: done, filesFailed: failed, replaced, ...(failed ? { message: lastError } : {}) });
    }
  }
  return results;
}

/** 문서 행 → 공개 규정 문서(아니면 null) */
export function importedDocOf(row: { id: string; agent_id: string | null; metadata: unknown }): ImportedDoc | null {
  const source = sourceOf(row.metadata);
  if (!source || !row.agent_id) return null;
  return { id: row.id, agentId: row.agent_id, source };
}

