import { randomUUID } from 'crypto';
// src/lib/assistant/stream.ts
import { defaultReservationIo, releaseRunUsage, type ReservationIo } from '@/lib/usage-reservation';
import { streamChat, complete } from '@/lib/llm';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { toolsFor } from '@/lib/capabilities';
import type { LlmContentBlock, LlmMessage, LlmServerTools, LlmTool, LlmUsage, LlmWebSource } from '@/lib/llm/types';
import type { Capability, TurnContext, ToolOutcome, GeneratedFileRef } from '@/lib/capabilities/types';
import type { ToolSource } from '@/lib/connectors';
import { MAX_OUTPUT_TOKENS, MAX_TOOL_ROUNDS, type PreparedTurn, type SendEvent, ANSWER_CUT_NOTICE } from './types';
import { dedupeLinks, buildMessageRows, saveMessages, mergeUsageByModel, buildUsageDetails, writeUsageLog } from './persist';
import { deliverNow, enqueueOutbound, shouldDeliver } from '@/lib/apps/outbound/deliver';
import { LlmApiError, friendlyLlmMessage, llmErrorKind } from '@/lib/llm/errors';
import { logSystem } from '@/lib/logger';
import { checkNumbers, numbersIn, NUMBER_CHECK_TOOLS } from './number-check';
import { researchNumbers } from './number-research';
import { searchLikeChat } from '@/lib/capabilities/doc-search';
import type { RetrievedChunk } from '@/lib/db';
import type { NumberCheck } from './persist';
import { findWeekdayMismatches } from '@/lib/weekday-check';
import { noda, nodaErrorFields, nodaTenant, NodaError, VERIFY_TIMEOUT_MS, type NodaVerifyResult } from '@/lib/noda';
import { appLookupRunner, runAppIntermediateSteps, type AppStepRecord } from '@/lib/apps/pipeline';
import { appDocSearchRunner } from '@/lib/apps/app-doc-lookup';
import { appWebSearchRunner } from '@/lib/apps/app-web-lookup';
import { appDataTableRunner } from '@/lib/apps/app-data-lookup';
import { executeAppLookup, type ToolResult } from '@/lib/connectors';
import { callExternalLookup } from '@/lib/apps/outbound/lookup';
import { AppInputError, appendToLastUserMessage, digestPieces } from '@/lib/apps/long-input';
import { APP_EMPTY_RESULT_MESSAGE, APP_LIMIT_OR_POLICY_MESSAGE, appRunCause } from '@/lib/apps/run-cause';
import { APP_TIME_BUDGET_CODE } from '@/lib/apps/stream';
import { isInputOnlyRun } from '@/lib/apps/resume';
import { checkTokenLimit } from '@/lib/usage-limit';
import { getAllowedModelIds } from '@/lib/model-policy';
import { STOP_POLL_MS, STOPPED_EMPTY_TEXT, watchStop } from './stop';
import { trailingNewlines } from '@/lib/text-trim';

const GENERIC_TURN_ERROR = '응답 생성 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.';

/** NODA 답변 검증(`/verify`). 테스트가 바꿔 끼운다 — 기본은 `noda.verifyAnswer` */
export type VerifyFn = (input: {
  tenant: string;
  answer: string;
  sources: { doc_id: string; chunk_id: string }[];
}) => Promise<NodaVerifyResult>;

export interface StreamTurnDeps {
  verify?: VerifyFn;
  /** 앱의 공공 데이터 조회 단계가 부르는 커넥터 — 시험이 바꿔 끼운다 */
  executeTool?: (toolName: string, input: Record<string, unknown>) => Promise<ToolResult>;
  /** 지금 시각(ms) — 앱 단계 시간 예산을 시험이 바꿔 끼운다 */
  now?: () => number;
  /**
   * 새 모델 호출을 시작하지 않을 마감 시각(ms) — 한 함수 호출에서 실행을 여럿 이어 도는 예약 실행기가 그 호출 전체의 마감을 넘긴다.
   * 턴의 시간 예산(시작 + `APP_STEP_TIME_BUDGET_MS`)과 둘 중 이른 쪽
   */
  deadlineAt?: number;
  /** 숫자 근거 다시 찾기(2026-11-08)와 앱의 문서 찾기 조회 단계(2026-11-09)가 부르는 문서 찾기 — 기본은 대화와 같은 `searchLikeChat`. 시험이 바꿔 끼운다 */
  searchDocs?: (query: string) => Promise<RetrievedChunk[] | null>;
  /**
   * '답변 멈추기'(2026-11-28, 0137) — 이 대화의 멈춤 요청(멈출 답 id)을 읽는다. 대화 화면 라우트만 준다 —
   * 주면 입력형 앱이 아닌 턴에서 `stopPollMs`마다 보고, 이 턴의 답 id면 받던 답을 그만둔다
   */
  stopRequested?: (conversationId: string) => Promise<string | null>;
  stopPollMs?: number;
  /** 앱 결과 보내기 기록 넣기(0076) — 시험이 바꿔 끼운다 */
  enqueueOutbound?: typeof enqueueOutbound;
  /** 넣은 보내기를 바로 한 번 보내기(2026-11-27) — 시험이 바꿔 끼운다. 넣기만 바꿔 끼운 시험은 보내지 않는다 */
  deliverNow?: (messageId: string) => Promise<unknown>;
  /** 앱의 기관 연동 시스템 조회 단계(0102)가 부르는 곳 — 기본은 `callExternalLookup`. 시험이 바꿔 끼운다 */
  externalLookup?: typeof callExternalLookup;
  /** 데이터 표 계산 조회(2026-11-26)의 목록·표·모델 — 시험이 바꿔 끼운다 */
  dataTableDeps?: Partial<import('@/lib/apps/app-data-lookup').AppDataLookupDeps>;
  /** 사용량 예약 풀기(0122) — 시험이 바꿔 끼운다 */
  reservationIo?: ReservationIo;
}

/**
 * 앱 실행의 시간 예산(2026-11-07) — 턴을 시작한 뒤 이만큼 지나면 긴 첨부 추리기·중간 단계의 **새** 모델 호출을 시작하지 않고 멈춘다.
 * 함수 시간 제한(`/api/chat`·연동·예약 모두 300초)에 걸려 함수가 끊기면 끝난 단계도 저장되지 않아 이어 실행조차 못 한다.
 * 3분에 멈추면 진행 중이던 호출 하나와 마지막 단계가 끝날 몫(약 2분)이 남고, 멈춘 기록은 저장돼 이어 실행할 수 있다(줄마다 반복은 끝난 줄부터).
 */
export const APP_STEP_TIME_BUDGET_MS = 180_000;
export const APP_TIME_BUDGET_MESSAGE = '처리 시간이 길어 여기서 멈췄습니다. 끝난 단계·줄은 기록에 남았습니다 — 이어 실행하거나, 입력·첨부를 줄여 다시 실행해 주세요.';

const defaultVerify: VerifyFn = (input) => noda.verifyAnswer(input);

/**
 * 호출한 쪽이 소유하는 누적 사용량. 루프가 도중에 던져도 이미 쓴 토큰이
 * 남도록 루프가 제자리에서 갱신한다 — 쓴 만큼 기록되지 않으면 조용한 과금 누락이다.
 */
export interface LoopProgress {
  usage: LlmUsage;
  capabilityUsage: LlmUsage[];
}

export interface LoopArgs {
  modelId: string;
  systemPrompt: string;
  messages: LlmMessage[];
  tools: LlmTool[];
  /** 도구 이름 → 맡은 능력 (capabilities/index.ts의 toolsFor) */
  owners: Map<string, Capability>;
  ctx: TurnContext;
  maxRounds: number;
  progress?: LoopProgress;
  /** 업체 서버에서 도는 도구(웹 검색, 2026-11-26) — 정의만 싣는다. 결과는 같은 응답의 블록으로 온다 */
  serverTools?: LlmServerTools;
  /** 직원의 '답변 멈추기'(2026-11-28) — 걸리면 받던 답을 그만두고 도구·다음 라운드를 부르지 않는다 */
  stopSignal?: AbortSignal;
  /**
   * 긴 답 이어 쓰기(2026-11-30) — 답이 출력 상한(`MAX_OUTPUT_TOKENS`)에 걸려 끊기면 `max`번까지, `until`(ms) 전이면
   * 이어 쓰라고 다시 부른다. 넘으면 끊겼다는 안내를 답 끝에 단다. 대화 턴만 준다(입력형 앱은 시간 예산·사용량 예약이 따로)
   */
  lengthContinue?: { max: number; until: number; now?: () => number };
}

/** 긴 답 이어 쓰기 — 한 턴에 몇 번까지(출력 상한 4,096토큰 × 3 ≈ 한글 1만 2천 자) */
export const MAX_LENGTH_CONTINUES = 2;
/** 이어 쓰기를 새로 시작하지 않을 때 — 턴 시작에서(대화 함수 한도 300초, 한 번에 60~90초 걸린다) */
export const LENGTH_CONTINUE_WINDOW_MS = 150_000;

/**
 * 답이 출력 상한에 걸려 끊겼을 때 보내는 이어 쓰기 요청. 새 사용자 메시지로 보낸다 — 앞 응답을 그대로 다시 보내면
 * 같은 자리에서 다시 시작하지 않는다
 */
export const CONTINUE_ANSWER_NOTICE =
  '앞 답변이 길이 제한으로 중간에 끊겼습니다. 끊긴 글자 바로 다음부터 이어서 쓰세요. ' +
  '앞에서 쓴 내용을 되풀이하거나 "이어서 쓰겠습니다" 같은 말을 붙이지 말고, 이어질 글만 쓰세요.';

/** 이어 쓰기를 다 쓰고도 끊겼을 때 답 끝에 다는 안내 — 화면과 저장에 함께 남는다(정의는 types.ts — 근거로 고쳐 쓰기도 쓴다) */
export { ANSWER_CUT_NOTICE } from './types';

/** 서버 도구가 긴 일을 멈춘 응답(`pause_turn`)을 이어 부르는 횟수 — 한 턴에 */
export const MAX_PAUSE_RESUMES = 3;
/** 답변이 아무것도 인용하지 않았을 때 출처로 보일 웹 검색 결과 수 */
export const WEB_RESULT_LINKS = 5;

/** 응답의 사용량을 턴 합에 더한다 — 웹 검색 횟수까지 */
function addUsage(total: LlmUsage, part: LlmUsage): void {
  total.input_tokens += part.input_tokens;
  total.output_tokens += part.output_tokens;
  if (part.web_search_requests) total.web_search_requests = (total.web_search_requests ?? 0) + part.web_search_requests;
  if (part.output_estimated) total.output_estimated = true;
}

export interface LoopResult {
  text: string;
  /** 대화 모델의 사용량. 모델은 실제로 부른 모델이다 */
  usage: LlmUsage;
  /** 능력 안에서 쓴 AI 사용량 */
  capabilityUsage: LlmUsage[];
  links: ToolSource[];
  files: GeneratedFileRef[];
  /** 이번 턴에 도구가 AI에게 보여 준 숫자 — 숫자 확인이 답변과 대조한다 */
  shownValues: number[];
  /** 첨부 도구(read_attachment·combine_tables)가 한 번이라도 성공했는가. 아니면 숫자 확인을 하지 않는다 */
  attachmentToolSucceeded: boolean;
  /** 직원이 답을 도중에 멈췄다(2026-11-28) — 받은 데까지만 */
  stopped?: boolean;
}

export const TOOL_LIMIT_NOTICE =
  '[중요] 도구 호출 한도에 도달해 더 이상 도구를 사용할 수 없습니다. 앞으로 무엇을 하겠다는 예고는 하지 마세요. ' +
  '지금까지 확보한 자료만으로 답변을 완성하되, 자료가 부족하면 무엇이 부족한지와 사용자가 무엇을 다시 물으면 되는지를 알려주세요.';

/**
 * 도구 결과 뒤에 모델이 글 없이 턴을 끝냈을 때 한 번 보내는 이어 쓰기 요청.
 * 같은 요청을 그대로 다시 보내면 모델은 이미 끝났다고 보고 또 빈 답을 낸다 — 새 사용자 메시지로 요청해야 한다
 * (Anthropic 문서 'Empty responses with end_turn').
 */
export const ANSWER_AFTER_TOOLS_NOTICE =
  '지금까지 도구로 확보한 자료로 처음 질문에 대한 답변을 작성해 주세요. 더 조회하겠다는 예고 없이 답변만 써 주세요.';

/** 도구를 돈 뒤 이어지는 글 앞에 넣을 줄바꿈 — 앞 글이 없거나 이미 줄바꿈으로 끝나면 없음, 한 줄바꿈이면 하나 더(문단) */
export function toolTextSeparator(before: string): string {
  if (!before.trim()) return '';
  // 끝 공백 안의 줄바꿈 수로 가른다 — 정규식 /\n\s*\n\s*$/ 은 빈 줄이 많으면 세제곱으로 느려진다(빈 줄 4,000개에 17초, 2026-12-15)
  const n = trailingNewlines(before);
  if (n >= 2) return '';
  return n === 1 ? '\n' : '\n\n';
}

export const TRUNCATED_TOOL_NOTICE =
  '작성할 내용이 길어 한 번에 파일로 만들지 못했습니다. 항목 분량을 줄이거나 나눠서 만들어 달라고 말씀해 주세요. ' +
  '대화에 쓴 초안이 있으면 그 글을 복사해 쓸 수 있습니다.';

async function executeCall(
  owners: Map<string, Capability>,
  call: { name: string; input: Record<string, unknown> },
  ctx: TurnContext
): Promise<ToolOutcome> {
  // 모델은 꺼내 준 도구만 부를 수 있지만 실행 직전에 한 번 더 확인한다
  const owner = owners.get(call.name);
  if (!owner?.execute) return { ok: false, text: `허용되지 않은 도구입니다: ${call.name}` };
  try {
    return await owner.execute(call.name, call.input, ctx);
  } catch (error) {
    // 한 능력이 실패해도 대화는 계속된다(설계 7.5). 이유는 모델과 화면에 함께 간다.
    console.error(`[assistant] ${call.name} 실행 오류:`, error);
    return {
      ok: false,
      text: `도구 실행 중 오류가 발생했습니다: ${error instanceof Error ? error.message : '알 수 없는 오류'}`,
    };
  }
}

export async function runToolLoop(args: LoopArgs, send: SendEvent): Promise<LoopResult> {
  const messages: LlmMessage[] = [...args.messages];
  const usage: LlmUsage = args.progress?.usage ?? { model: args.modelId, input_tokens: 0, output_tokens: 0 };
  usage.model = args.modelId;
  const capabilityUsage: LlmUsage[] = args.progress?.capabilityUsage ?? [];
  const links: ToolSource[] = [];
  const files: GeneratedFileRef[] = [];
  const shownValues: number[] = [];
  let attachmentToolSucceeded = false;
  const tools = args.tools.length > 0 ? args.tools : undefined;
  const serverTools = args.serverTools?.webSearch ? args.serverTools : undefined;
  let text = '';
  let toolsRan = false;
  // 웹 검색(2026-11-26) — 답이 인용한 곳이 출처, 인용이 없으면 찾은 곳 앞 몇 개
  const citedLinks: ToolSource[] = [];
  const searchedLinks: ToolSource[] = [];
  let pauses = 0;
  let continues = 0;
  let stopped = false;
  const signal = args.stopSignal ? { signal: args.stopSignal } : {};
  // 도구를 돈 뒤 이어지는 글 앞에 문단을 띄운다(2026-12-04) — 도구 앞 글('…만들겠습니다!')과 뒤 글('완료되었습니다!')이
  // 붙어 한 문장처럼 보이고 그대로 저장·복사·내보내기에 갔다. 끊긴 답 이어 쓰기·서버 도구 멈춤은 이어 붙이는 것이라 띄우지 않는다
  let breakBeforeText = false;
  const emitText = (piece: string) => {
    if (breakBeforeText) {
      breakBeforeText = false;
      const sep = toolTextSeparator(text);
      if (sep) { text += sep; send({ event: 'delta', data: { text: sep } }); }
    }
    text += piece;
    send({ event: 'delta', data: { text: piece } });
  };

  /**
   * 도구 없이 답만 받는 마지막 호출. 요청은 시스템 지시만이 아니라 **도구 결과 뒤 사용자 메시지**로도 보낸다 —
   * 도구 결과 바로 뒤에서 tool_choice=none으로만 부르면 모델이 글 없이 end_turn을 낸다(실측 2026-10-23: Sonnet 4.6,
   * 법령 조회 4회 뒤 8토큰 빈 답 → 사용자 메시지를 붙이자 2,496자 답). 도구 정의는 유지한다 — 빼면 이력의 tool_use
   * 블록 때문에 400이다. 돌려준 글은 화면(delta)과 저장에 그대로 간다.
   */
  const answerWithoutTools = async (userNotice: string, systemExtra?: string): Promise<string> => {
    messages.push({ role: 'user', content: userNotice });
    let answer = '';
    for await (const event of streamChat({
      model: args.modelId,
      system: systemExtra ? `${args.systemPrompt}\n\n${systemExtra}` : args.systemPrompt,
      messages,
      maxTokens: MAX_OUTPUT_TOKENS,
      tools,
      toolChoice: 'none',
      ...(serverTools ? { serverTools } : {}),
      ...signal,
    })) {
      if (event.type === 'text') {
        answer += event.text;
        emitText(event.text);
      } else if (event.type === 'citation') {
        noteCitation(event.source);
      } else if (event.type === 'done') {
        addUsage(usage, event.usage);
        if (event.stopReason === 'stopped') stopped = true;
      }
    }
    return answer;
  };
  const noteCitation = (source: LlmWebSource) => {
    citedLinks.push({ title: source.title, url: source.url });
    // 인용한 원문 조각의 숫자는 AI가 본 숫자다(숫자 확인이 웹 근거 숫자를 '확인되지 않음'으로 잡지 않게)
    if (source.citedText) for (const v of numbersIn(source.citedText)) shownValues.push(v);
  };

  for (let round = 0; round < args.maxRounds; round++) {
    const calls: { id: string; name: string; input: Record<string, unknown> }[] = [];
    let roundText = '';
    let stopReason: string | null = null;
    let rawContent: Record<string, unknown>[] | undefined;

    for await (const event of streamChat({
      model: args.modelId,
      system: args.systemPrompt,
      messages,
      maxTokens: MAX_OUTPUT_TOKENS,
      tools,
      ...(serverTools ? { serverTools } : {}),
      ...signal,
    })) {
      if (event.type === 'text') {
        roundText += event.text;
        emitText(event.text);
      } else if (event.type === 'tool_use') {
        calls.push({ id: event.id, name: event.name, input: event.input });
      } else if (event.type === 'server_tool_use') {
        // 웹 검색이 돌기 시작함 — 화면에 '찾는 중'(우리가 실행하지 않는다). 동적 거르기의 코드 실행은 보이지 않는다
        if (event.name === 'web_search') send({ event: 'tool_start', data: { name: 'web_search', input: event.input } });
        // 서버 도구 앞뒤 글도 띄운다(2026-12-14 실제 API — Opus 5가 '검색해 보겠습니다.결과 형식이 달라서…'로 붙여 냈다)
        breakBeforeText = true;
      } else if (event.type === 'server_tool_result') {
        const found = event.sources.slice(0, WEB_RESULT_LINKS).map((s) => ({ title: s.title, url: s.url }));
        searchedLinks.push(...found);
        send({ event: 'tool_end', data: { name: event.name, ok: event.ok, sources: found, files: [] } });
      } else if (event.type === 'citation') {
        noteCitation(event.source);
      } else {
        addUsage(usage, event.usage);
        stopReason = event.stopReason;
        rawContent = event.content;
      }
    }

    // 직원이 멈췄다 — 받은 데까지만 두고 도구·다음 라운드를 부르지 않는다(끝난 응답 뒤에 멈춘 것도)
    if (stopReason === 'stopped' || args.stopSignal?.aborted) {
      stopped = true;
      break;
    }

    // 서버 도구(웹 검색)가 긴 일을 멈췄다 — 받은 응답을 그대로 돌려주면 서버가 이어 간다(사용자 메시지를 붙이지 않는다). 라운드로 세지 않고 턴에 몇 번까지
    if (stopReason === 'pause_turn' && rawContent?.length && pauses < MAX_PAUSE_RESUMES) {
      pauses++;
      messages.push({ role: 'assistant', content: rawContent.map((block) => ({ type: 'provider_raw' as const, block })) });
      round--;
      continue;
    }

    if (stopReason === 'max_tokens' && calls.length > 0) {
      // 출력 상한에 걸려 마지막 tool_use 입력이 미완성이다(어댑터는 깨진 JSON을 {}로 준다).
      // 실행하면 빈 입력으로 도구가 돌므로 부르지 않고, 사용자가 다음 행동을 알 수 있게
      // 안내를 글에 남긴다 — delta로 보내므로 화면과 저장에 모두 남는다.
      console.warn('[assistant] 출력 상한으로 도구 호출이 잘림 — 실행하지 않음', calls.map((c) => c.name));
      const notice = text ? `\n\n${TRUNCATED_TOOL_NOTICE}` : TRUNCATED_TOOL_NOTICE;
      text += notice;
      send({ event: 'delta', data: { text: notice } });
      break;
    }

    // 글만 쓰다 출력 상한에 걸렸다 — 끊긴 답이 다 된 답처럼 남지 않게 이어 쓰게 하거나(대화 턴), 끊겼다고 밝힌다
    if (stopReason === 'max_tokens' && calls.length === 0 && args.lengthContinue && roundText.trim()) {
      const lc = args.lengthContinue;
      if (continues < lc.max && (lc.now ?? Date.now)() < lc.until) {
        continues++;
        messages.push({
          role: 'assistant',
          content: rawContent?.length
            ? rawContent.map((block) => ({ type: 'provider_raw' as const, block }))
            : [{ type: 'text', text: roundText }],
        });
        messages.push({ role: 'user', content: CONTINUE_ANSWER_NOTICE });
        round--;
        continue;
      }
      const notice = `\n\n${ANSWER_CUT_NOTICE}`;
      text += notice;
      send({ event: 'delta', data: { text: notice } });
      break;
    }

    if (stopReason !== 'tool_use' || calls.length === 0) {
      // 도구 결과를 받고도 글 없이 끝났다 — 사용자는 "찾아볼게요" 같은 도입부만 받는다. 한 번만 이어 쓰기를 요청한다
      if (toolsRan && !roundText.trim()) {
        console.warn('[assistant] 도구 결과 뒤 빈 답 — 이어 쓰기 요청');
        await answerWithoutTools(ANSWER_AFTER_TOOLS_NOTICE);
      }
      break;
    }

    // 모델이 만든 턴을 그대로 이력에 더한다 (글 + tool_use 블록). 서버 도구(웹 검색)를 쓴 응답은 받은 블록 그대로 —
    // 검색 결과(암호화)·인용·생각 블록을 다시 만들 수 없다
    const assistantBlocks: LlmContentBlock[] = [];
    if (rawContent?.length) {
      for (const block of rawContent) assistantBlocks.push({ type: 'provider_raw', block });
    } else {
      if (roundText) assistantBlocks.push({ type: 'text', text: roundText });
      for (const call of calls) assistantBlocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.input });
    }
    messages.push({ role: 'assistant', content: assistantBlocks });

    const resultBlocks: LlmContentBlock[] = [];
    for (const call of calls) {
      // 도구를 도는 사이에 멈췄다 — 남은 도구는 부르지 않는다
      if (args.stopSignal?.aborted) { stopped = true; break; }
      send({ event: 'tool_start', data: { name: call.name, input: call.input } });
      const outcome = await executeCall(args.owners, call, args.ctx);
      const callLinks = outcome.sources?.links ?? [];
      const callFiles = outcome.files ?? [];
      links.push(...callLinks);
      files.push(...callFiles);
      if (outcome.usage) capabilityUsage.push(...outcome.usage);
      // 값을 밝히지 않은 도구(법령·통계 등)는 돌려준 글의 숫자가 곧 보여 준 숫자다.
      // 표 하나가 수만 칸이라 펼쳐 넘기지(push(...)) 않는다 — 인자 수 상한에 걸린다
      for (const v of outcome.shownValues ?? numbersIn(outcome.text)) shownValues.push(v);
      if (outcome.ok && NUMBER_CHECK_TOOLS.has(call.name)) attachmentToolSucceeded = true;
      send({ event: 'tool_end', data: { name: call.name, ok: outcome.ok, sources: callLinks, files: callFiles } });
      resultBlocks.push({ type: 'tool_result', tool_use_id: call.id, content: outcome.text, is_error: !outcome.ok });
    }
    if (stopped) break;
    messages.push({ role: 'user', content: resultBlocks });
    toolsRan = true;
    breakBeforeText = true;

    if (round === args.maxRounds - 1) {
      // 상한에 걸렸다. 그냥 끝내면 방금 받은 도구 결과를 모델에 돌려주지 못해
      // 사용자는 "찾아볼게요" 같은 도입부만 받는다. 도구 없이 한 번 더 불러 답을 마무리시킨다.
      console.warn('[assistant] 도구 라운드 상한 도달 — tool_choice=none으로 마무리');
      send({ event: 'tool_limit', data: { rounds: args.maxRounds } });
      await answerWithoutTools(TOOL_LIMIT_NOTICE, TOOL_LIMIT_NOTICE);
    }
  }

  // 웹 출처 — 답이 인용한 곳, 인용이 없으면 찾은 곳 앞 몇 개(같은 주소는 한 번)
  const webLinks = citedLinks.length ? citedLinks : searchedLinks.slice(0, WEB_RESULT_LINKS);
  return { text, usage, capabilityUsage, links: dedupeLinks([...links, ...webLinks]), files, shownValues, attachmentToolSucceeded, stopped };
}

/** 이 턴의 사용량을 모델별로 한 행씩 기록한다. 토큰이 없으면 남기지 않는다 */
async function logChatUsage(turn: PreparedTurn, usages: LlmUsage[], extra: Record<string, unknown>): Promise<void> {
  for (const usage of mergeUsageByModel(usages)) {
    if (usage.input_tokens + usage.output_tokens <= 0) continue;
    await writeUsageLog({
      departmentId: turn.ctx.departmentId,
      userId: turn.ctx.userId,
      action: 'chat_message',
      resourceType: 'conversation',
      resourceId: turn.conversationId,
      details: buildUsageDetails(usage, {
        agent_id: turn.ctx.agentId,
        agent_version: turn.ctx.agentVersion,
        chunks_retrieved: turn.chunks.length,
        // 유사도 하한(0.80)을 다시 정할 근거. 질문 원문은 남기지 않는다(설계 5절)
        doc_dropped: turn.docDropped,
        model_substituted: turn.modelSubstituted,
        ...(turn.appResumeFrom ? { app_resume_from: turn.appResumeFrom, app_reused_steps: turn.appResumeRecords?.filter(step => step.reused).length ?? 0 } : {}),
        ...(turn.appDraftSavedAt ? { app_draft: true } : {}),
        ...extra,
      }),
    });
  }
}

/**
 * NODA 답변 검증 — 감사 기록으로만 남긴다(판정 R1: 화면의 '확인되지 않은 숫자'는 로컬 대조 하나로 낸다).
 * 근거(`turn.verifySources`)가 없거나 답이 비었으면 부르지 않는다. 한 번만, `VERIFY_TIMEOUT_MS`까지만 기다린다 —
 * 넘기면 진행 중인 요청은 버리고 검증 없이 저장한다. 실패는 운영 기록에만(답변 글·파일 이름은 남기지 않는다)
 */
async function verifyTurn(turn: PreparedTurn, answer: string, verify: VerifyFn): Promise<NodaVerifyResult | null> {
  if (turn.verifySources.length === 0 || !answer.trim()) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const call = Promise.resolve().then(() =>
      // 공통 자료실 근거만 있던 턴은 그 공통 보관함으로(S5 설계 5.5), 아니면 비서 보관함
      verify({ tenant: turn.verifyTenant ?? nodaTenant(turn.ctx.agentId), answer, sources: turn.verifySources })
    );
    // 시간 제한으로 버린 요청이 뒤늦게 실패해도 처리되지 않은 거부로 남지 않게
    call.catch(() => {});
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new NodaError('NODA 답변 검증이 시간 안에 끝나지 않았습니다.', 'timeout')), VERIFY_TIMEOUT_MS);
    });
    return await Promise.race([call, timeout]);
  } catch (error) {
    await logSystem({
      level: 'warning',
      category: 'api',
      message: 'NODA 답변 검증 실패 — 검증 없이 저장',
      details: {
        agent_id: turn.ctx.agentId,
        ...nodaErrorFields(error),
      },
      orgId: turn.ctx.organizationId,
    });
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * 한 턴을 흘려보낸다. 시작 뒤의 실패는 SSE error로 알린다.
 *
 * 순서: meta → 도구 루프(delta·tool_*) → 숫자 확인·NODA 검증 → 메시지 저장 → 사용 기록 → 제목 → done
 */
export async function streamTurn(turn: PreparedTurn, rawSend: SendEvent, deps: StreamTurnDeps = {}): Promise<void> {
  try {
    await runTurn(turn, rawSend, deps);
  } finally {
    // 앱 실행의 사용량 예약(0122)은 실행을 마치면(실패해도) 푼다 — 못 풀어도 기한이 지나면 세지 않는다
    if (turn.usageReservationId) await releaseRunUsage(deps.reservationIo ?? defaultReservationIo(), turn.usageReservationId, turn.ctx.departmentId);
  }
}

async function runTurn(turn: PreparedTurn, rawSend: SendEvent, deps: StreamTurnDeps): Promise<void> {
  // 보내기 실패(연결 끊김)가 저장·사용 기록을 건너뛰게 하면 안 된다. 답변을
  // 받지 못한 사용자도 새로고침하면 대화를 볼 수 있어야 하고, 쓴 토큰은 청구된다.
  // 라우트도 enqueue 실패를 삼키지만 실행기가 그 약속에 기대지 않는다.
  const send: SendEvent = (event) => {
    try {
      rawSend(event);
    } catch {
      // 클라이언트가 떠났다
    }
  };

  // 답변 id를 미리 정해 `done`에 싣는다 — 화면이 방금 받은 답변을 평가할 수 있게(2026-11-05).
  // `meta`에도 싣는다 — 화면이 이 답을 멈출 때 무엇을 멈추는지 밝힌다(2026-11-28)
  const messageIds = { user: randomUUID(), assistant: randomUUID() };
  // 대화 id와 출처를 먼저 보내 화면이 바로 반영하게 한다
  send({ event: 'meta', data: { conversation_id: turn.conversationId, chunks: turn.chunks, message_id: messageIds.assistant } });
  // 답변 멈추기 — 입력형 앱 실행은 멈추지 않는다(끝난 단계를 기록하는 이어 실행 길이 따로 있다)
  const stopper = deps.stopRequested && !turn.appSteps?.length
    ? watchStop({ conversationId: turn.conversationId, messageId: messageIds.assistant, read: deps.stopRequested, everyMs: deps.stopPollMs ?? STOP_POLL_MS, orgId: turn.ctx.organizationId })
    : null;

  const now = deps.now ?? Date.now;
  const deadline = Math.min(now() + APP_STEP_TIME_BUDGET_MS, deps.deadlineAt ?? Infinity);
  const progress: LoopProgress = {
    usage: { model: turn.modelId, input_tokens: 0, output_tokens: 0 },
    capabilityUsage: [],
  };
  let result: LoopResult;
  const appRecords: AppStepRecord[] = turn.appResumeRecords?.map(record => ({ ...record })) ?? (turn.appSteps ?? []).map(step => ({ name: step.name, status: 'pending' }));
  // 고른 문서도 원자료다 — 이어 실행은 원자료가 바뀌지 않는 입력만 실행에서(문서가 바뀌면 같은 결과가 아니다)
  const savedInputs = isInputOnlyRun(turn.ctx.capabilities, turn.ctx.attachments.length + (turn.appDocuments?.length ?? 0)) ? turn.appStepInputs : undefined;
  const updateStep = (index: number) => send({ event: 'app_step', data: { index, total: appRecords.length, step: { ...appRecords[index] } } });
  // 모델을 한 번 더 부르기 전마다 기관 한도·모델 정책을 다시 본다 — 긴 첨부 추리기와 중간 단계가 같은 검사를 쓴다
  const guard = async () => {
    // 시간 예산을 먼저(DB를 부르지 않는다) — 넘었으면 직원이 고칠 수 있는 안내로 멈춰 기록을 저장한다
    if (now() > deadline) throw new AppInputError(APP_TIME_BUDGET_MESSAGE);
    // 자기 실행의 사용량 예약(0122)은 빼고 본다 — 세면 예약한 몫 때문에 자기가 멈춘다
    const limit = await checkTokenLimit(turn.ctx.departmentId, turn.ctx.userId, { excludeReservationId: turn.usageReservationId });
    const allowed = await getAllowedModelIds(turn.ctx.organizationId);
    if (!limit.allowed || !allowed.includes(turn.modelId)) throw new Error(APP_LIMIT_OR_POLICY_MESSAGE);
  };
  const appMaterial = turn.appMaterialPieces ? { pieces: turn.appMaterialPieces.pieces.length, chars: turn.appMaterialPieces.chars } : undefined;
  try {
    // 긴 첨부 — 조각마다 추린 글을 원자료 자리(마지막 사용자 메시지·숫자 확인의 질문 글)에 덧붙인 뒤 단계로 간다
    if (turn.appMaterialPieces) {
      const digest = await digestPieces({
        ...turn.appMaterialPieces, model: turn.modelId, system: turn.systemPrompt, usage: progress.usage, complete, guard,
        update: (index, total, phase) => send({ event: 'app_material', data: { index, total, ...(phase ? { phase } : {}) } }),
      });
      turn.messages = appendToLastUserMessage(turn.messages, digest);
      turn.ctx.message += digest;
    }
    const staged = turn.appSteps?.length ? await runAppIntermediateSteps({
      steps: turn.appSteps, records: appRecords, model: turn.modelId, system: turn.systemPrompt,
      inputs: turn.appStepInputs,
      files: turn.appFileNames,
      messages: turn.messages, usage: progress.usage, complete, update: updateStep,
      // 문서 찾기 조회 단계(2026-11-09)는 이 턴의 비서·기관으로 대화와 같은 찾기 — 시험은 searchDocs로 바꿔 끼운다
      guard, lookup: appLookupRunner(turn.ctx, deps.executeTool ?? executeAppLookup, appDocSearchRunner(turn.ctx, deps.searchDocs ? ({ query }) => deps.searchDocs!(query) : undefined, turn.appLookupAgents ?? []),
        // 기관 연동 시스템 조회(0102) — 이 턴의 기관·앱으로, 승인된 곳인지는 부를 때마다 다시 본다
        (query, endpoint, action) => (deps.externalLookup ?? callExternalLookup)({ organizationId: turn.ctx.organizationId, agentId: turn.ctx.agentId, appName: turn.appName ?? '앱', appVersion: turn.ctx.agentVersion }, { endpointId: endpoint, action, query }),
        // 웹 검색 조회(2026-11-26) — 기관 스위치(대화 준비가 읽음)·앱 능력·모델을 부를 때마다 보고, 쓴 토큰·검색 횟수를 이 실행의 사용량에
        appWebSearchRunner({ ctx: turn.ctx, model: turn.modelId, usage: progress.usage, guard }),
        // 데이터 표 계산(2026-11-26) — 이 앱 비서 문서함의 표 파일로, AI는 지시만·숫자는 엔진. 쓴 토큰은 이 실행의 사용량에
        appDataTableRunner({ ctx: turn.ctx, model: turn.modelId, usage: progress.usage, guard, ...(deps.dataTableDeps ? { deps: deps.dataTableDeps } : {}) })),
    }) : null;
    result = await runToolLoop(
      {
        modelId: turn.modelId,
        systemPrompt: staged?.system ?? turn.systemPrompt,
        messages: staged?.messages ?? turn.messages,
        tools: staged ? [] : turn.tools,
        owners: staged ? new Map() : toolsFor(turn.capabilities, turn.ctx).owners,
        ctx: turn.ctx,
        maxRounds: staged ? 1 : MAX_TOOL_ROUNDS,
        progress,
        ...(!staged && turn.serverTools ? { serverTools: turn.serverTools } : {}),
        ...(stopper ? { stopSignal: stopper.signal } : {}),
        // 긴 답 이어 쓰기 — 대화 턴만(입력형 앱은 시간 예산·사용량 예약을 따로 셈)
        ...(!turn.appSteps?.length ? { lengthContinue: { max: MAX_LENGTH_CONTINUES, until: now() + LENGTH_CONTINUE_WINDOW_MS, now } } : {}),
      },
      send
    );
    stopper?.end();
    if (staged) {
      if (!result.text.trim()) throw new Error(APP_EMPTY_RESULT_MESSAGE);
      appRecords[appRecords.length - 1].status = 'completed'; appRecords[appRecords.length - 1].output = result.text;
      updateStep(appRecords.length - 1);
    }
  } catch (error) {
    stopper?.end();
    console.error('[assistant] streaming error:', error);
    // 이미 끝난 라운드와 능력이 쓴 토큰은 청구 대상이다. 던졌다고 지우면 기록이 빠진다.
    await logChatUsage(turn, [progress.usage, ...progress.capabilityUsage], { aborted: true });
    if (appRecords.length) {
      for (let i = 0; i < appRecords.length; i++) {
        if (appRecords[i].status === 'running') appRecords[i].status = 'failed';
        else if (appRecords[i].status === 'pending') appRecords[i].status = 'not_run';
      }
      // 멈춘 까닭(2026-11-26) — 코드만(오류 원문은 남기지 않음). 멈춘 단계에, 그런 단계가 없으면(단계 전에 멈춤) 처음 실행하지 못한 단계에
      const at = appRecords.findIndex(r => r.status === 'failed') >= 0 ? appRecords.findIndex(r => r.status === 'failed') : appRecords.findIndex(r => r.status === 'not_run');
      if (at >= 0) {
        const step = turn.appSteps?.[at];
        appRecords[at].cause = appRunCause({
          message: error instanceof Error ? error.message : '',
          llm: error instanceof LlmApiError ? llmErrorKind(error) : null,
          appInput: error instanceof AppInputError,
          timeBudget: error instanceof AppInputError && error.message === APP_TIME_BUDGET_MESSAGE,
          lookupStep: Boolean(step?.lookup || step?.research),
        });
      }
      for (let i = 0; i < appRecords.length; i++) updateStep(i);
      try {
        await saveMessages(buildMessageRows({ conversationId: turn.conversationId, userId: turn.ctx.userId,
          userContent: turn.storedUserContent, assistantText: savedInputs && appRecords.some(step => step.status === 'completed') ? '단계 처리 중 중단됐습니다. 완료된 결과를 확인한 뒤 이어서 실행하거나 새로 실행해 주세요.' : '단계 처리 중 중단됐습니다. 완료된 단계 결과를 확인하고 새로 실행해 주세요.',
          chunks: turn.chunks, links: [], files: [], attachments: [], agentVersion: turn.ctx.agentVersion,
          documentsSkipped: turn.documentsSkipped, docTags: turn.docTags, basisDate: turn.basisDate, appSteps: appRecords, appInputs: savedInputs, appResumeFrom: turn.appResumeFrom, appDraftSavedAt: turn.appDraftSavedAt, appMaterial, appDocuments: turn.appDocuments }));
      } catch { /* A failed persistence call must not suppress the SSE error or usage log. */ }
    }
    // 원문(결제 상태·키 오류 등)은 운영 기록에만 남기고 직원에게는 할 일을 알려 주는 안내만 보낸다.
    // 크레딧·키 문제는 직원이 기다려도 풀리지 않으므로 슈퍼관리자 로그에서 바로 보이게 critical로 둔다.
    const kind = error instanceof LlmApiError ? llmErrorKind(error) : null;
    await logSystem({
      level: kind === 'unavailable' ? 'critical' : 'error',
      category: 'api',
      message: kind === 'unavailable' ? 'AI 서비스 사용 불가(결제·키 확인 필요)' : 'AI 응답 생성 실패',
      details: {
        error: error instanceof Error ? error.message : String(error),
        status: error instanceof LlmApiError ? error.status : null,
        model: turn.modelId,
      },
      orgId: turn.ctx.organizationId,
    });
    // 직원이 고칠 수 있는 입력 문제(긴 첨부 추리기 실패)는 그 글을 그대로 — 일반 안내로는 무엇을 줄여야 하는지 모른다
    // 처리 시간 예산에 멈췄고 이어 갈 기록을 저장했으면 코드를 붙인다 — 실행 화면이 끝난 단계부터 자동으로 이어 간다(2026-11-08)
    const timeBudget = error instanceof AppInputError && error.message === APP_TIME_BUDGET_MESSAGE && Boolean(savedInputs);
    send({ event: 'error', data: { message: friendlyLlmMessage(error) ?? (error instanceof AppInputError ? error.message : GENERIC_TURN_ERROR), ...(timeBudget ? { code: APP_TIME_BUDGET_CODE } : {}) } });
    return;
  }

  // 숫자 확인(설계 5.4, S4-b 판정 R1) — 첨부 도구가 성공했거나 문서 근거가 있었던 턴만. 시스템 프롬프트(첨부 개요의
  // 행 수·NODA 근거 묶음)와 직원의 질문에 적힌 숫자, 도구가 보여 준 숫자(법령·통계 포함)가 AI가 본 숫자다 — 그 합집합에
  // 없는 숫자만 '확인되지 않음'. 답변 글은 고치지 않는다
  let numberCheck: NumberCheck | null = null;
  if (result.attachmentToolSucceeded || turn.chunks.length > 0 || appRecords.length > 0) {
    // 앱의 공공 데이터 조회 결과도 AI가 본 자료다(모델이 쓴 중간 결과는 아니다 — 그 숫자를 옮기면 확인되지 않음으로 남긴다)
    const looked = appRecords.flatMap(step => step.kind === 'lookup' && step.status === 'completed' && step.output ? numbersIn(step.output) : []);
    const shown = result.shownValues.concat(numbersIn(turn.systemPrompt), numbersIn(turn.ctx.message), looked);
    const unverified = checkNumbers(result.text, shown);
    if (unverified.length > 0) numberCheck = { unverified };
  }
  // 숫자 근거 다시 찾기(2026-11-08) — 문서 근거로 답한 대화 턴에서 확인되지 않은 숫자가 든 문장으로 같은 문서 찾기를 한 번 더(모델 호출 없음, 5초까지).
  // 다시 찾은 근거 글에 그 숫자가 있으면 '다시 찾아 확인'으로 옮긴다. 답변은 고치지 않는다
  if (numberCheck && turn.chunks.length > 0 && !turn.documentsSkipped && appRecords.length === 0 && !result.stopped) {
    const search = deps.searchDocs ?? ((query: string) => searchLikeChat({ agentId: turn.ctx.agentId, organizationId: turn.ctx.organizationId, query, viewerDepartmentId: turn.ctx.departmentId }));
    const research = await researchNumbers({ answer: result.text, unverified: numberCheck.unverified, search });
    if (research.rechecked.length) numberCheck = { unverified: research.unverified, rechecked: research.rechecked };
  }

  // 날짜와 요일 맞대기(2026-12-13) — 달력을 실어도 모델이 요일을 틀린다('1. 16.(금)' — 토요일). 모든 답에서, 답은 고치지 않고 알린다
  const weekdayCheck = findWeekdayMismatches(result.text);

  // NODA 답변 검증 — 저장 전에 불러 결과를 함께 저장한다(감사 기록). 화면 목록에는 더하지 않는다(판정 R1)
  // 멈춘 답은 검증하지 않는다(받은 데까지라 근거 대조가 뜻이 없다)
  const verify = result.stopped ? null : await verifyTurn(turn, result.text, deps.verify ?? defaultVerify);
  const saveError = await saveMessages(
    buildMessageRows({
      messageIds,
      conversationId: turn.conversationId,
      userId: turn.ctx.userId,
      userContent: turn.storedUserContent,
      // 멈춘 답은 받은 데까지 — 아무것도 받기 전에 멈췄으면 그렇다고 적는다(빈 답은 이어지는 대화 이력에서 어긋난다)
      assistantText: result.stopped && !result.text.trim() ? STOPPED_EMPTY_TEXT : result.text,
      stopped: result.stopped,
      historyDropped: turn.historyDropped,
      chunks: turn.chunks,
      // 조회 단계의 원문 링크도 답변 출처로 — 답이 '출처를 밝히라'는 지시를 따랐는지 사람이 원문으로 확인한다
      links: dedupeLinks([...result.links, ...appRecords.flatMap(step => step.kind === 'lookup' && step.status === 'completed' ? step.sources ?? [] : [])]),
      files: result.files,
      attachments: turn.ctx.attachments.filter((a) => a.isNew).map((a) => ({ id: a.id, file_name: a.fileName })),
      agentVersion: turn.ctx.agentVersion,
      appSteps: appRecords,
      appInputs: savedInputs,
      appResumeFrom: turn.appResumeFrom,
      appDraftSavedAt: turn.appDraftSavedAt,
      appMaterial,
      appDocuments: turn.appDocuments,
      numberCheck,
      weekdayCheck,
      documentsSkipped: turn.documentsSkipped,
      docTags: turn.docTags,
      basisDate: turn.basisDate,
      verify,
    })
  );
  // 앱 결과 보내기(0076) — 끝까지 마친 실행만, 저장된 답변을 보낼 차례에 넣는다(답을 다 보낸 뒤 바로 한 번 보내고, 못 보내면 앱 예약 실행기가 5분마다). 실패해도 답에는 영향 없음
  let queuedDelivery = false;
  if (shouldDeliver({ endpointId: turn.appDeliverEndpointId, draft: Boolean(turn.appDraftSavedAt), saved: !saveError, text: result.text, steps: appRecords })) {
    if (await (deps.enqueueOutbound ?? enqueueOutbound)({ organizationId: turn.ctx.organizationId, endpointId: turn.appDeliverEndpointId!, agentId: turn.ctx.agentId, messageId: messageIds.assistant, userId: turn.ctx.userId, ...(turn.appDeliverAction ? { action: turn.appDeliverAction } : {}) }) === 'queued') queuedDelivery = true;
    // 더 보낼 곳(2026-11-26) — 곳마다 보내기 기록 하나(사람 확인·다시 보내기·알림은 곳마다 따로). 하나가 실패해도 나머지는 넣는다
    for (const more of turn.appDeliverMore ?? []) {
      if (more.endpointId === turn.appDeliverEndpointId) continue;
      if (await (deps.enqueueOutbound ?? enqueueOutbound)({ organizationId: turn.ctx.organizationId, endpointId: more.endpointId, agentId: turn.ctx.agentId, messageId: messageIds.assistant, userId: turn.ctx.userId, ...(more.action ? { action: more.action } : {}) }) === 'queued') queuedDelivery = true;
    }
  }
  if (saveError) {
    // 답변은 이미 흘러갔으므로 요청을 실패시킬 수 없다. 저장 실패는 알린다 —
    // 모르면 새로고침 뒤 내용이 사라진 이유를 알 수 없다.
    send({ event: 'error', data: { message: '답변은 생성됐지만 대화 저장에 실패했습니다. 필요하면 내용을 복사해 두세요.' } });
  }

  // 모델이 다르면 단가가 다르므로 모델별로 한 행씩
  await logChatUsage(turn, [result.usage, ...result.capabilityUsage], result.stopped ? { stopped: true, ...(result.usage.output_estimated ? { output_estimated: true } : {}) } : {});

  // 새 대화면 제목. 이 턴의 모델로 부른다 — 기본 모델이 기관 허용 목록에
  // 없을 수 있다. 쓴 토큰도 기록한다(예전에는 빠져 있었다).
  let title: string | null = null;
  if (turn.isNewConversation) {
    try {
      const completion = await complete({
        model: turn.modelId,
        maxTokens: 40,
        messages: [
          {
            role: 'user',
            content: `다음 질문을 20자 이내 한국어 제목으로 요약해줘. 제목만 출력하고 다른 설명은 하지 마: "${turn.ctx.message}"`,
          },
        ],
      });
      await writeUsageLog({
        departmentId: turn.ctx.departmentId,
        userId: turn.ctx.userId,
        action: 'conversation_title',
        resourceType: 'conversation',
        resourceId: turn.conversationId,
        details: buildUsageDetails(completion.usage, { agent_id: turn.ctx.agentId }),
      });
      const autoTitle = completion.text.trim().replace(/^["']|["']$/g, '').slice(0, 30);
      if (autoTitle) {
        await supabaseAdmin.from('conversations').update({ title: autoTitle }).eq('id', turn.conversationId);
        title = autoTitle;
      }
    } catch (error) {
      // 제목 생성 실패는 대화에 영향이 없다. 다만 이유는 남긴다 — 모르면 제목이
      // 계속 '대화 with ...'로 남는 원인을 찾을 수 없다.
      console.warn('[assistant] 제목 생성 실패', error);
    }
  }

  send({ event: 'done', data: { usage: result.usage, title, number_check: numberCheck, ...(weekdayCheck.length ? { weekday_check: { mismatches: weekdayCheck } } : {}), ...(saveError ? {} : { message_id: messageIds.assistant }), ...(result.stopped ? { stopped: true } : {}), ...(turn.historyDropped ? { history_dropped: turn.historyDropped } : {}) } });
  // 결과 보내기 — 답을 다 보낸 뒤 그 자리에서 한 번(2026-11-27, 예전엔 5분 실행기를 기다림). 실패하면 실행기가 다시 보낸다
  const sendNow = deps.deliverNow ?? (deps.enqueueOutbound ? null : deliverNow);
  if (queuedDelivery && sendNow) await sendNow(messageIds.assistant).catch(() => undefined);
}
