'use client';

import { readWeekdayCheck, type WeekdayMismatch } from '@/lib/weekday-check';
import { LOGIN_AGAIN_LABEL, questionToRestore, sessionEndedText } from '@/lib/session-ended';
import { AGENT_UNUSABLE_NOTE, AGENT_UNUSABLE_PLACEHOLDER, agentUnusable } from '@/lib/agent-unusable';
import { findJumpTarget, JUMP_HIGHLIGHT_MS, jumpDomId, takePendingJump } from '@/lib/chat-jump';
import { canRetryTurn, retryRequest, RETRY_TURN_LABEL, type TurnFailure } from '@/lib/chat-retry';
import { PASTE_AS_FILE_LABEL, pastedTextFile, readHistoryDropped, QUESTION_COUNT_FROM, QUESTION_MAX_CHARS, questionLength, questionTooLongMessage } from '@/lib/chat-limits';
import { useState, useRef, useEffect, useCallback, type DragEvent } from 'react';
import { actionErrorText, requestJson, serverErrorText } from '@/lib/ok-json';
import { useBranding } from '@/lib/use-branding';
import { useSession } from 'next-auth/react';
import { draftKey, draftOnSwitch, loadDraft, pruneDrafts, removeDraft, saveDraft } from '@/lib/chat-draft';
import MessageBubble from './MessageBubble';
import { isNearBottom, jumpLabel } from './scroll-follow';
import { fetchConversation, loadStep, prevAfterDiscard } from '@/lib/conversation-load';
import SourcePanel from './SourcePanel';
import { SOURCE_DOCK_PAD_CLASS } from './source-dock';
import { PendingFileChips, ConversationAttachments } from './AttachmentChips';
import DocTagFilter from './DocTagFilter';
import { chatToolChips } from '@/lib/chat-tools';
import { isBasisDate } from '@/lib/chat-basis-date';
import { useFileAttachments } from './useFileAttachments';
import ReusableFilePicker from './ReusableFilePicker';
import SavedPromptPicker from './SavedPromptPicker';
import ChatInstructionsButton from './ChatInstructionsButton';
import { insertPrompt } from '@/lib/saved-prompts-spec';
import AnswerFeedback from './AnswerFeedback';
import type { MessageFeedback } from '@/lib/message-feedback-spec';
import type { Agent, RetrievedChunk } from '@/lib/db';
import AppStepResults from '@/components/apps/AppStepResults';
import AppResultExport from '@/components/apps/AppResultExport';
import AppResumeLink from '@/components/apps/AppResumeLink';
import { appStepsCompleted, type AppStepRecord } from '@/lib/apps/pipeline';
import { APP_DRAFT_BADGE, APP_DRAFT_FOLLOWUP_NOTE } from '@/lib/apps/draft';
import {
  MAX_CHAT_IMAGES,
  IMAGE_ACCEPT_ATTRIBUTE,
  validateChatImages,
  type ChatImage,
} from '@/lib/chat-images';
import { fileToChatImage } from '@/lib/image-resize';
import { ATTACH_BUSY_TEXT, hasDraggedFiles, pastedFiles } from '@/lib/chat-drop';
import { connectorShortLabel } from '@/lib/connector-labels';
import { connectorIdsOf } from '@/lib/agent-form';
import { acceptsChatImages, acceptsChatFiles, hasDocSearch } from '@/lib/capabilities/settings';
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENTS_PER_SEND } from '@/lib/attachments/limits';
import { isImeComposing } from '@/lib/ime';
import { readRechecked, type RecheckedNumber } from '@/lib/assistant/number-research';
import { questionText, readRevision, revisionEligibility, type RevisionView } from '@/lib/assistant/answer-revise-spec';
import { canRegenerate, REDO_FAILED } from './redo-turn';
import { localMessageId } from './local-message-id';
import { ANSWER_REWRITES, ANSWER_REWRITE_HINT } from '@/lib/answer-rewrite';
import { FOLLOW_UP_BUTTON_HINT, FOLLOW_UP_BUTTON_LABEL, FOLLOW_UP_EMPTY_MESSAGE, FOLLOW_UP_FAILED_MESSAGE, fillFollowUp } from '@/lib/follow-up-spec';
import { FollowUpChips } from '@/components/chat/FollowUpChips';
import { useInFlight } from '@/lib/use-in-flight';
import { STOP_FAILED, STOPPED_EMPTY_TEXT } from '@/lib/assistant/stop-spec';
import AnswerRevision from './AnswerRevision';
import AnswerExport from './AnswerExport';
import { ReportViewButton } from './ReportView';
import { insertQuote } from '@/lib/chat-quote';
import { signalAnswerFinished } from '@/lib/tab-signal';
import { dayDivider, lastKnownTime, messageTime } from '@/lib/chat-time';
import { copyAnswer, COPY_FAILED_TEXT } from '@/lib/answer-copy';
import { conversationMarkdown, CONVERSATION_COPIED_TEXT } from './conversation-copy';
import { cutTarget, hasSavedAnswer, STREAM_CUT_GAVE_UP, STREAM_CUT_MAX_CHECKS, STREAM_CUT_MESSAGE, STREAM_CUT_POLL_MS, type StreamCut } from '@/lib/stream-cut';

interface ToolLink {
  title: string;
  url: string;
}

interface Message {
  appSteps?: AppStepRecord[];
  /** 시험 판 실행(0053)의 답변 — 이름표를 달고 이어 실행 길을 숨긴다(2026-11-12) */
  appDraft?: boolean;
  appInputs?: Record<string, string>;
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** 저장된 시각(또는 이번에 보낸 때) — 날짜 구분선·질문 시각(2026-11-30, `chat-time.ts`) */
  createdAt?: string;
  /** 사용자가 이 메시지에 붙인 이미지 미리보기 (blob URL) */
  imagePreviews?: string[];
  /** 사용자가 이 메시지에 붙인 파일 (이름만 남는다) */
  attachments?: { id: string; file_name: string }[];
  sources?: RetrievedChunk[];
  /** 외부 도구가 돌려준 출처 링크 */
  links?: ToolLink[];
  /** 비서가 만든 파일 */
  files?: { id: string; file_name: string; size_bytes: number }[];
  /** 숫자 확인 — 원본·계산 결과에서 확인되지 않은 숫자 */
  numberCheck?: string[];
  /** 답변 근거에는 없었지만 문서를 다시 찾아 확인한 숫자(2026-11-08) */
  numberRechecked?: RecheckedNumber[];
  /** 날짜와 맞지 않는 요일(2026-12-13) */
  weekdayCheck?: WeekdayMismatch[];
  /** 참고 문서 없이 답함 — 문서를 못 불러와 일반 답변으로 받은 응답 */
  documentsSkipped?: boolean;
  /** '문서 좁히기'로 고른 태그로 찾은 답(2026-11-23) */
  docTags?: string[];
  /** 적용 기준일로 찾은 답(2026-11-26) */
  basisDate?: string;
  /** 참고 문서를 불러오지 못해 거절된 안내 말풍선 — 다시 묻기·일반 답변 단추가 붙는다 */
  refusal?: boolean;
  error?: string;
  /** 로그인이 끝나 거절된 요청(2026-12-01) — '다시 로그인' 단추 */
  sessionEnded?: boolean;
  /** 다시 보낼 수 있는 실패(2026-11-30, `chat-retry.ts`) — 마지막 말풍선이면 '다시 보내기' 단추 */
  retryable?: boolean;
  /** 직원이 도중에 멈춘 답(2026-11-28) */
  stopped?: boolean;
  /** 앞 대화가 길어 AI가 보지 않은 메시지 수(2026-12-01) */
  historyDropped?: number;
  /** 저장된 답변의 DB id — 평가할 수 있다(불러온 답변은 id, 방금 받은 답변은 done의 message_id) */
  savedId?: string;
  /** 내가 남긴 평가(0064) */
  feedback?: MessageFeedback | null;
  /** 근거로 고쳐 쓴 답(2026-11-08) — 원래 답변과 따로 */
  revision?: RevisionView | null;
}

/** 보낸 요청 그대로 — 거절 뒤 '다시 묻기'가 똑같이 다시 보낸다 */
interface TurnRequest {
  message: string;
  conversationId: string | null;
  images: ChatImage[];
  attachmentIds: string[];
  /** '문서 좁히기'로 고른 태그 — 거절 뒤 '다시 묻기'도 같은 태그로 */
  docTags: string[];
  /** 적용 기준일(2026-11-26) — 비면 오늘 기준 */
  basisDate: string;
}

/** 답을 받는 동안의 입력창 안내 — 다음 질문은 적어 둘 수 있고 보내기는 답이 끝난 뒤 */
export const ANSWER_WAIT_PLACEHOLDER = '답을 받는 동안 다음 질문을 적어 둘 수 있습니다 — 보내기는 답이 끝난 뒤에';

/** 서버 거절 코드 — 문서 보관소(NODA)를 부르지 못했다 */
const DOCUMENTS_UNAVAILABLE_CODE = 'documents_unavailable';
const DOCUMENTS_UNAVAILABLE_MESSAGE = '참고 문서를 지금 불러오지 못했습니다 — 잠시 뒤 다시 물어 주세요';

/** 도구 이름 → 사용자에게 보일 문구 */
const TOOL_LABELS: Record<string, string> = {
  law_search: '국가법령정보에서 법령을 찾는 중',
  law_get_articles: '법령 조문을 읽는 중',
  list_templates: '쓸 수 있는 양식을 찾는 중',
  read_template: '양식의 항목을 읽는 중',
  fill_template: '문서 파일을 만드는 중',
  web_search: '웹에서 찾는 중',
};

function toolLabel(name: string) {
  return TOOL_LABELS[name] ?? `${name} 실행 중`;
}

const AVATAR_COLORS = [
  'bg-indigo-500', 'bg-violet-500', 'bg-blue-500',
  'bg-teal-500', 'bg-emerald-500', 'bg-pink-500',
];
function pickBg(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffff;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

export interface ChatInterfaceProps {
  selectedAgent: Agent;
  conversationId: string | null;
  onConversationCreated: (id: string) => void;
  onChangeAgent: () => void;
  /** 첫 화면 입력창에 적은 질문 — 대화를 열자마자 한 번 보낸다(2026-11-06, 전에는 적은 글이 버려졌다) */
  initialMessage?: string | null;
}

type ModelOption = {
  id: string;
  label: string;
  note: string;
  inputPerMTok: number;
  outputPerMTok: number;
};

const CONV_LOAD_FAILED = '대화를 지금 불러오지 못했습니다. 앞서 나눈 내용은 지워지지 않았습니다.';
const CONV_NOT_FOUND = '대화를 찾을 수 없습니다.';

export default function ChatInterface({
  selectedAgent,
  conversationId,
  onConversationCreated,
  onChangeAgent,
  initialMessage = null,
}: ChatInterfaceProps) {
  const branding = useBranding();
  // 기관이 허용한 모델(0021). 비서의 모델을 보여주는 데만 쓴다.
  const [models, setModels] = useState<ModelOption[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  // 저장된 대화를 열다 못 읽은 것(2026-11-20) — 빈 새 대화 안내·앞 대화의 메시지로 보이지 않게. '다시 불러오기'는 convReload를 올린다
  const [convLoadError, setConvLoadError] = useState<string | null>(null);
  // 이 대화의 비서를 더 쓸 수 없다(2026-12-01, `agent-unusable.ts`) — 입력창을 막고 까닭을 보인다
  const [agentBlocked, setAgentBlocked] = useState(false);
  const [convReload, setConvReload] = useState(0);
  // 현재 실행 중인 도구 이름 (없으면 null)
  const [activeTool, setActiveTool] = useState<string | null>(null);
  // 보내기 전에 붙여 둔 이미지. 전송 후 비운다.
  const [pendingImages, setPendingImages] = useState<{ image: ChatImage; preview: string }[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [preparingImages, setPreparingImages] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 사진 읽기가 꺼진 비서는 서버가 사진을 거절한다. 버튼을 두면 보낸 뒤에야 실패를 안다.
  // 지난 대화를 열 때도 대화 조회의 join이 capabilities·model_id를 함께 준다.
  // 그래도 모를 때는 버튼을 두고 서버 판정에 맡긴다(표시일 뿐, 실제 제한은 서버).
  const canAttachImages =
    selectedAgent.capabilities === undefined || acceptsChatImages(selectedAgent.capabilities);
  // 파일 받아 읽기도 같은 원칙 - 표시일 뿐이고 서버가 거절한다
  const canAttachFiles =
    selectedAgent.capabilities === undefined || acceptsChatFiles(selectedAgent.capabilities);
  const fileAttach = useFileAttachments(canAttachFiles);
  // '문서 좁히기'(2026-11-23) — 문서 찾기가 켜진 비서만. 다른 비서로 바꾸면 비운다(아래 effect)
  const canFilterDocs = selectedAgent.capabilities !== undefined && hasDocSearch(selectedAgent.capabilities);
  const [docTags, setDocTags] = useState<string[]>([]);
  // 적용 기준일(2026-11-26) — 비면 오늘. 그날 시행 중인 판으로 찾는다
  const [basisDate, setBasisDate] = useState('');
  // 입력창 '도구'(2026-12-25) — 접어 두고 누르면 편다. 다른 비서로 바꾸면 접는다(앞 비서의 도구 칸이 남지 않게)
  const [toolsOpen, setToolsOpen] = useState(false);
  // 지침은 대화에만 붙는다(입력형 앱 실행에는 붙지 않는다) — 저장 여부는 지침 단추가 알린다
  const [instructionsActive, setInstructionsActive] = useState(false);
  const toolChips = chatToolChips(canFilterDocs ? docTags : [], canFilterDocs ? basisDate : '', !selectedAgent.app_definition && instructionsActive);
  useEffect(() => { setDocTags([]); setToolsOpen(false); }, [selectedAgent.id]);
  // 보낼 때마다 올려 대화의 첨부 목록을 다시 불러오게 한다
  const [attachmentsRefresh, setAttachmentsRefresh] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  /** 맨 아래를 따라 내릴지 — 사용자가 위로 올려 읽으면 false */
  const followRef = useRef(true);
  // '맨 아래로' 단추(2026-11-30) — 위로 올려 읽는 동안만 보인다. 예전엔 따라 내리기를 멈춘 뒤 돌아갈 길이 스크롤뿐이었다
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  function followBottom() {
    followRef.current = true;
    setAwayFromBottom(false);
  }
  // '답변 다시 받기·질문 고쳐 묻기'(2026-11-28) — 마지막 턴을 지우는 중·실패 글
  const [redoBusy, setRedoBusy] = useState(false);
  const [redoError, setRedoError] = useState<string | null>(null);
  // 이어 물을 질문(2026-12-24) — 마지막 답 아래 단추를 누를 때만 AI를 한 번 부른다. 그 답(savedId)에만 보이고 저장하지 않는다
  const [followUps, setFollowUps] = useState<{ messageId: string; questions: string[]; note: string | null } | null>(null);
  const followUpFlight = useInFlight();
  const loadFollowUps = (messageId: string) => followUpFlight.run('follow-ups', async () => {
    const r = await requestJson(`/api/messages/${encodeURIComponent(messageId)}/follow-ups`, { method: 'POST' });
    if (!r.ok) { setFollowUps({ messageId, questions: [], note: serverErrorText(r.body, FOLLOW_UP_FAILED_MESSAGE) }); return; }
    const raw = (r.body as { data?: { questions?: unknown } } | null)?.data?.questions;
    const questions = Array.isArray(raw) ? raw.filter((q): q is string => typeof q === 'string' && q.trim().length > 0).slice(0, 3) : [];
    setFollowUps({ messageId, questions, note: questions.length === 0 ? FOLLOW_UP_EMPTY_MESSAGE : null });
  });
  // 답변 멈추기(2026-11-28) — 받고 있는 답(대화·답 id는 meta로 받음). 입력형 앱 실행은 멈추지 않는다
  const stopTargetRef = useRef<{ conversationId: string; messageId: string } | null>(null);
  const [stopState, setStopState] = useState<'idle' | 'ready' | 'stopping'>('idle');
  const [stopError, setStopError] = useState<string | null>(null);
  // 끊긴 답 불러오기(2026-11-30, `stream-cut.ts`) — 연결이 끊긴 답. 저장되면 대화를 다시 읽는다
  const [streamCut, setStreamCut] = useState<(StreamCut & { bubbleId: string }) | null>(null);
  // 대화 전체 복사(2026-11-30, `conversation-copy.ts`) — 복사했다/못 했다는 글
  const [copyAllNote, setCopyAllNote] = useState<string | null>(null);
  async function copyWholeConversation() {
    const ok = await copyAnswer(conversationMarkdown(messages));
    setCopyAllNote(ok ? CONVERSATION_COPIED_TEXT : COPY_FAILED_TEXT);
  }
  useEffect(() => { setCopyAllNote(null); }, [conversationId]);
  /** 오른쪽 근거 창에 연 근거. 다른 대화를 열면 닫는다 */
  const [openSource, setOpenSource] = useState<RetrievedChunk | null>(null);
  const closeSource = useCallback(() => setOpenSource(null), []);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevConvIdRef = useRef<string | null>(null);
  // 문서를 불러오지 못해 거절된 요청 - 안내의 '다시 묻기'가 이 요청을 그대로 다시 보낸다
  const refusedRequestRef = useRef<TurnRequest | null>(null);
  // 실패한 답의 요청(2026-11-30) — 말풍선 아래 '다시 보내기'가 똑같이 다시 보낸다
  const failedRequestRef = useRef<{ req: TurnRequest; skipDocuments: boolean } | null>(null);

  useEffect(() => {
    fetch('/api/models')
      .then((r) => r.json())
      .then((r) => {
        if (!r.ok) return;
        const list: ModelOption[] = r.data ?? [];
        setModels(list);
      })
      .catch(() => {});
  }, []);

  // 답이 흘러나오는 동안 맨 아래를 따라가는 것은 사용자가 맨 아래 근처에 있을 때뿐이다.
  // 글자 조각마다 무조건 내리면 참고 자료·출처 때문에 위로 밀린 답을 올려 읽을 수 없다(2026-10-23).
  // 새 질문을 보내거나 다른 대화를 열면 다시 따라간다.
  useEffect(() => {
    if (followRef.current) messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages]);

  // 찾은 자리로 가기 — 그 메시지가 그려지면 가운데로 내리고 잠깐 표시한 뒤 표시를 뗀다
  const [jumpTarget, setJumpTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!jumpTarget) return;
    const el = document.getElementById(jumpDomId(jumpTarget));
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'auto' });
    const timer = setTimeout(() => setJumpTarget(null), JUMP_HIGHLIGHT_MS);
    return () => clearTimeout(timer);
    // 메시지와 한 번에 그려진다(같은 묶음의 상태 바꾸기) — 메시지가 바뀔 때마다 다시 끌어내리지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTarget]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 140)}px`;
  }, [inputMessage]);

  // 쓰던 질문 잃지 않기(2026-11-30, `chat-draft.ts`) — 입력창의 글을 대화마다 이 탭에 두고, 대화를 바꾸면 그 대화에 둔 글로 바꾼다.
  // 예전엔 쓰던 글이 다른 대화를 열어도 남아 엉뚱한 대화로 보내졌고, 새로 고치면 사라졌다
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const currentDraftKey = userId ? draftKey(userId, conversationId) : null;
  const draftKeyRef = useRef<string | null>(null);
  /** 첫 질문을 보내 방금 만든 대화 — 같은 화면이라 쓰던 글을 그대로 옮긴다 */
  const justCreatedRef = useRef<string | null>(null);
  useEffect(() => {
    const prevKey = draftKeyRef.current;
    if (currentDraftKey === prevKey) return;
    draftKeyRef.current = currentDraftKey;
    if (!currentDraftKey) return;
    const carry = Boolean(prevKey && conversationId && justCreatedRef.current === conversationId);
    justCreatedRef.current = null;
    pruneDrafts();
    setInputMessage((cur) => {
      const next = draftOnSwitch({ hadKey: prevKey !== null, carry, current: cur, stored: loadDraft(currentDraftKey) });
      if (carry) { saveDraft(currentDraftKey, cur); if (prevKey) removeDraft(prevKey); }
      return next;
    });
  }, [currentDraftKey, conversationId]);
  useEffect(() => {
    if (draftKeyRef.current) saveDraft(draftKeyRef.current, inputMessage);
  }, [inputMessage]);

  // conversationId가 바뀌면 메시지 로드
  useEffect(() => {
    // 무엇을 할지는 `conversation-load.ts`가 정한다 — 방금 만든 대화·같은 대화면 그대로 둔다
    const step = loadStep(prevConvIdRef.current, conversationId);
    if (step === 'same') return;
    prevConvIdRef.current = conversationId;
    followBottom();
    setOpenSource(null);

    setAgentBlocked(false);
    if (step === 'blank' || !conversationId) {
      setMessages([]);
      setConvLoadError(null);
      setLoadingConv(false);
      return;
    }

    // 다른 저장된 대화로 바꾸는 것이다(방금 만든 대화는 위에서 걸러진다) — 읽기 전에 앞 대화의 메시지를 지운다.
    // 예전엔 읽기에 실패하면 앞 대화의 메시지가 새 대화 아래 그대로 남았고(보낸 글은 새 대화로 간다),
    // 첫 화면에서 열었으면 빈 새 대화 안내가 보였다. 늦게 온 앞 대화의 응답도 버린다
    let active = true;
    setMessages([]);
    setJumpTarget(null);
    setConvLoadError(null);
    setLoadingConv(true);
    fetchConversation<{ messages?: unknown[]; feedback?: Record<string, MessageFeedback>; agent_usable?: unknown }>(conversationId)
      .then((loaded) => {
        if (!active) return;
        if (!loaded.ok) {
          setConvLoadError(loaded.notFound ? CONV_NOT_FOUND : CONV_LOAD_FAILED);
          return;
        }
        setAgentBlocked(agentUnusable(loaded.data.agent_usable));
        const result = { data: loaded.data };
        // 출처는 source_references(JSONB)에 들어 있다.
        // 예전에는 m.sources를 읽어 항상 undefined였고, 대화를 다시 열면
        // 출처가 사라졌다.
        setMessages(
          ((result.data.messages ?? []) as never[]).map(
            (m: {
              id: string;
              role: 'user' | 'assistant';
              content: string;
              created_at?: string;
              source_references?: {
                app_steps?: AppStepRecord[];
                app_inputs?: Record<string, string>;
                chunks?: RetrievedChunk[];
                links?: ToolLink[];
                files?: { id: string; file_name: string; size_bytes: number }[];
                attachments?: { id: string; file_name: string }[];
                number_check?: { unverified?: string[]; rechecked?: unknown };
                weekday_check?: unknown;
                documents_skipped?: boolean;
                stopped?: boolean;
                history_dropped?: unknown;
                doc_tags?: unknown;
                basis_date?: unknown;
                revision?: unknown;
                app_draft?: unknown;
              };
            }) => ({
              id: m.id,
              createdAt: typeof m.created_at === 'string' ? m.created_at : undefined,
              savedId: m.role === 'assistant' ? m.id : undefined,
              feedback: m.role === 'assistant' ? (result.data.feedback?.[m.id] ?? null) : undefined,
              role: m.role,
              // 이름 칩으로 보이므로 저장된 '[첨부 파일: ...]' 표시 줄은 뺀다
              content: m.role === 'user' && m.source_references?.attachments?.length
                ? m.content.replace(/^\[첨부 파일: [^\n]*\]\n?/m, '')
                : m.content,
              sources: m.source_references?.chunks,
              appSteps: m.source_references?.app_steps,
              appInputs: m.source_references?.app_inputs,
              appDraft: m.role === 'assistant' && m.source_references?.app_draft ? true : undefined,
              links: m.source_references?.links,
              files: m.source_references?.files,
              attachments: m.role === 'user' ? m.source_references?.attachments : undefined,
              numberCheck: m.role === 'assistant' && m.source_references?.number_check?.unverified?.length
                ? m.source_references.number_check.unverified
                : undefined,
              numberRechecked: m.role === 'assistant' && readRechecked(m.source_references?.number_check?.rechecked).length
                ? readRechecked(m.source_references?.number_check?.rechecked)
                : undefined,
              weekdayCheck: m.role === 'assistant' && readWeekdayCheck(m.source_references?.weekday_check).length
                ? readWeekdayCheck(m.source_references?.weekday_check)
                : undefined,
              documentsSkipped: m.role === 'assistant' && m.source_references?.documents_skipped === true
                ? true
                : undefined,
              stopped: m.role === 'assistant' && m.source_references?.stopped === true ? true : undefined,
              historyDropped: m.role === 'assistant' ? readHistoryDropped(m.source_references?.history_dropped) : undefined,
              docTags: m.role === 'assistant' && Array.isArray(m.source_references?.doc_tags) && m.source_references.doc_tags.every((t) => typeof t === 'string') && m.source_references.doc_tags.length
                ? (m.source_references.doc_tags as string[])
                : undefined,
              basisDate: m.role === 'assistant' && isBasisDate(m.source_references?.basis_date) ? m.source_references.basis_date : undefined,
              revision: m.role === 'assistant' ? readRevision(m.source_references?.revision) : undefined,
            })
          )
        );
        // 대화 목록 찾기 결과로 열었으면 찾기 글이 든 자리로(2026-11-30, `chat-jump.ts`) — 맨 아래로 따라가지 않는다
        const jumpQuery = takePendingJump(conversationId);
        if (jumpQuery) {
          const rows = ((result.data.messages ?? []) as { id?: unknown; content?: unknown }[])
            .map((m) => ({ id: String(m.id ?? ''), content: typeof m.content === 'string' ? m.content : '' }));
          const target = findJumpTarget(rows, jumpQuery);
          if (target) {
            followRef.current = false;
            setJumpTarget(target);
          }
        }
      })
      .catch(() => { if (active) setConvLoadError(CONV_LOAD_FAILED); })
      .finally(() => { if (active) setLoadingConv(false); });
    return () => {
      active = false;
      // 이 읽기를 버렸으니 다음 실행이 무엇이든(같은 대화 다시·새 대화·다른 대화) 처음부터 하게 한다
      prevConvIdRef.current = prevAfterDiscard(prevConvIdRef.current, conversationId);
    };
  }, [conversationId, convReload]);

  // 끊긴 답 불러오기 — 저장된 답이 대화에 생기면 대화를 다시 읽는다. 다른 대화로 가면 그만둔다
  useEffect(() => {
    if (!streamCut) return;
    if (conversationId !== streamCut.conversationId) { setStreamCut(null); return; }
    let active = true;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      checks += 1;
      const loaded = await fetchConversation<{ messages?: unknown[] }>(streamCut.conversationId);
      if (!active) return;
      if (loaded.ok && hasSavedAnswer(loaded.data.messages, streamCut.messageId)) {
        prevConvIdRef.current = null;
        setConvReload(n => n + 1);
        setStreamCut(null);
        return;
      }
      if (checks >= STREAM_CUT_MAX_CHECKS) {
        setMessages(prev => prev.map(m => (m.id === streamCut.bubbleId ? { ...m, error: STREAM_CUT_GAVE_UP } : m)));
        setStreamCut(null);
        return;
      }
      timer = setTimeout(check, STREAM_CUT_POLL_MS);
    };
    timer = setTimeout(check, STREAM_CUT_POLL_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [streamCut, conversationId]);

  // 에이전트가 바뀌면 메시지 초기화
  useEffect(() => {
    if (!conversationId) setMessages([]);
  }, [selectedAgent.id, conversationId]);

  // 사진을 받지 않는 비서로 바뀌면 붙여 둔 사진을 놓는다(보내면 서버가 거절한다)
  useEffect(() => {
    if (canAttachImages) return;
    setPendingImages(prev => {
      prev.forEach(p => URL.revokeObjectURL(p.preview));
      return prev.length > 0 ? [] : prev;
    });
  }, [canAttachImages]);

  // 첨부 단추 하나가 사진과 파일을 함께 받는다. 사진은 지금 흐름, 그 밖은 파일 흐름
  const handlePicked = (files: FileList | File[]) => {
    setImageError(null);
    const picked = Array.from(files);
    const isImage = (f: File) => f.type.startsWith('image/');
    const images = picked.filter(isImage);
    const others = picked.filter(f => !isImage(f));

    if (images.length > 0 && !canAttachImages) {
      setImageError('이 비서는 사진을 읽지 않습니다.');
    }
    if (others.length > 0 && !canAttachFiles) {
      setImageError('이 비서는 파일을 읽지 않습니다. 사진만 첨부할 수 있습니다.');
    }
    if (others.length > 0 && canAttachFiles) fileAttach.addFiles(others);
    if (images.length > 0 && canAttachImages) void addImages(images);
  };

  // 답변 일부로 이어 묻기(2026-11-29) — 고른 글을 인용으로 넣고, 그 아래에 이어 적게 입력창 끝에 둔다
  const quoteIntoInput = (text: string) => {
    setInputMessage((cur) => insertQuote(cur, text));
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta || ta.disabled) return;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    });
  };

  // 끌어 놓기·붙여 넣기(2026-11-29) — 첨부 단추로 고른 것과 같은 길(handlePicked). 단추가 막힌 때는 막는다
  const [dragActive, setDragActive] = useState(false);
  const dragDepth = useRef(0);
  /** 입력창의 긴 글을 TXT 첨부로 — 붙인 뒤 입력창을 비워 무엇을 물을지 적게 한다 */
  const pasteAsFile = () => {
    const f = pastedTextFile(inputMessage);
    if (!f.body || !canAttachFiles) return;
    attachFromOutside([new File([f.body], f.name, { type: f.type })]);
    setInputMessage('');
    textareaRef.current?.focus();
  };

  const attachFromOutside = (files: File[]) => {
    if (files.length === 0) return;
    if (isLoading || preparingImages) { setImageError(ATTACH_BUSY_TEXT); return; }
    if (!canAttachImages && !canAttachFiles) { setImageError('이 비서는 파일·사진을 받지 않습니다.'); return; }
    handlePicked(files);
  };
  // 파일을 끌 때만 막는다 — 놓친 파일을 브라우저가 열어 대화 화면을 떠나지 않게. 글을 끌 때는 그대로
  const dropHandlers = {
    onDragEnter: (e: DragEvent) => {
      if (!hasDraggedFiles(e.dataTransfer?.types)) return;
      e.preventDefault();
      dragDepth.current += 1;
      setDragActive(true);
    },
    onDragOver: (e: DragEvent) => {
      if (!hasDraggedFiles(e.dataTransfer?.types)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (e: DragEvent) => {
      if (!hasDraggedFiles(e.dataTransfer?.types)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragActive(false);
    },
    onDrop: (e: DragEvent) => {
      if (!hasDraggedFiles(e.dataTransfer?.types)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragActive(false);
      attachFromOutside(Array.from(e.dataTransfer.files ?? []));
    },
  };

  // 오류 문구는 handlePicked가 비운다 - 여기서 비우면 섞어 고른 파일의 안내가 지워진다
  const addImages = async (picked: File[]) => {
    if (!canAttachImages) return;
    if (picked.length === 0) return;

    const room = MAX_CHAT_IMAGES - pendingImages.length;
    if (room <= 0) {
      setImageError(`이미지는 ${MAX_CHAT_IMAGES}장까지 첨부할 수 있습니다.`);
      return;
    }

    setPreparingImages(true);
    try {
      const added: { image: ChatImage; preview: string }[] = [];
      for (const file of picked.slice(0, room)) {
        try {
          // 브라우저에서 줄여 보낸다. 요청 본문 상한과 토큰이 함께 줄어든다.
          added.push({ image: await fileToChatImage(file), preview: URL.createObjectURL(file) });
        } catch (err) {
          setImageError(actionErrorText(err, '이미지를 처리하지 못했습니다.'));
        }
      }
      if (added.length > 0) setPendingImages(prev => [...prev, ...added]);
      if (picked.length > room) {
        setImageError(`이미지는 ${MAX_CHAT_IMAGES}장까지 첨부할 수 있습니다.`);
      }
    } finally {
      setPreparingImages(false);
    }
  };

  const removeImage = (index: number) => {
    setImageError(null);
    setPendingImages(prev => {
      // blob URL을 놓아주지 않으면 대화가 길어질수록 메모리가 는다
      URL.revokeObjectURL(prev[index]?.preview ?? '');
      return prev.filter((_, i) => i !== index);
    });
  };

  // 지금 입력창 글 — 응답을 기다린 뒤(닫힌 값이 아니라) 읽는다(로그인이 끝난 질문 되돌리기)
  const inputRef = useRef(inputMessage);
  inputRef.current = inputMessage;
  const questionChars = questionLength(inputMessage);
  const questionTooLong = questionChars > QUESTION_MAX_CHARS;

  const handleSendMessage = async () => {
    const fileIds = fileAttach.readyIds;
    if ((!inputMessage.trim() && pendingImages.length === 0 && fileIds.length === 0) || isLoading) return;
    if (preparingImages || fileAttach.busy) return;
    // 질문 길이 상한(2026-11-30) — 서버도 거절하지만, 보내기 전에 막아 입력창의 글을 그대로 둔다
    if (questionTooLong) return;
    // 쓸 수 없는 비서의 대화(2026-12-01) — 보내면 404·403으로 거절된다
    if (agentBlocked) return;

    // 화면 검사는 편의일 뿐이고 서버가 다시 본다. 다만 여기서 걸러야
    // 사용자가 보낸 뒤에야 거절당하는 일이 없다.
    const images = pendingImages.map(p => p.image);
    const localError = validateChatImages(images);
    if (localError) {
      setImageError(localError);
      return;
    }

    // 파일만 보낼 때 서버가 저장하는 문장과 같게 보인다 - 지난 대화를 열어도 같은 화면이 된다
    const fileOnlyText = '첨부한 파일을 살펴보고 요약해 주세요.';
    // 거절되면 되돌릴 준비된 칩(clear 전에 잡아 둔다)
    const sentChips = fileAttach.chips.filter(c => c.stage === 'ready' && c.attachment);
    const userMsg: Message = {
      id: localMessageId(),
      role: 'user',
      createdAt: new Date().toISOString(),
      content: inputMessage.trim() || (fileIds.length > 0 ? fileOnlyText : ''),
      imagePreviews: pendingImages.map(p => p.preview),
      attachments: fileAttach.chips
        .filter(c => c.stage === 'ready' && c.attachment)
        .map(c => ({ id: c.attachment!.id, file_name: c.name })),
    };

    // 거절 안내가 남아 있으면 치운다 - 새 질문 뒤에 옛 요청이 다시 나가지 않게
    followBottom();
    setMessages(prev => [...prev.filter(m => !m.refusal), userMsg]);
    setInputMessage('');
    // 미리보기 URL은 말풍선이 계속 쓰므로 여기서 revoke 하지 않는다
    setPendingImages([]);
    fileAttach.clear();
    setImageError(null);

    await sendTurn(
      {
        message: userMsg.content || '이 이미지를 설명해주세요.',
        conversationId,
        images,
        attachmentIds: fileIds,
        docTags: canFilterDocs ? docTags : [],
        basisDate: canFilterDocs && isBasisDate(basisDate) ? basisDate : '',
      },
      sentChips,
      false,
    );
  };

  /** 거절 안내의 단추 — 안내 말풍선(과 단추)을 지우고 같은 요청을 다시 보낸다. 사용자 말풍선은 그대로 */
  const resendRefused = async (skipDocuments: boolean) => {
    const req = refusedRequestRef.current;
    if (!req || isLoading) return;
    refusedRequestRef.current = null;
    followBottom();
    setMessages(prev => prev.filter(m => !m.refusal));
    await sendTurn(req, [], skipDocuments);
  };

  /** 실패한 답 다시 보내기 — 실패 말풍선을 지우고 같은 요청을 보낸다. 사용자 말풍선은 그대로 */
  const retryFailed = async (bubbleId: string) => {
    const failed = failedRequestRef.current;
    if (!failed || isLoading) return;
    failedRequestRef.current = null;
    followBottom();
    setMessages(prev => prev.filter(m => m.id !== bubbleId));
    await sendTurn(failed.req, [], failed.skipDocuments);
  };

  /**
   * 마지막 답변 다시 받기·질문 고쳐 묻기(2026-11-28) — 서버가 마지막 질문·답을 지운 뒤에만 화면에서도 뺀다.
   * 다시 받기는 같은 질문을 같은 태그·기준일·일반 답변 여부로 다시 보낸다(대화에 붙인 파일은 대화에 그대로 있어 다시 붙이지 않는다)
   */
  const redoLastTurn = async (mode: 'again' | 'edit') => {
    const last = messages[messages.length - 1];
    const question = messages[messages.length - 2];
    if (isLoading || redoBusy || !conversationId || !last?.savedId || last.role !== 'assistant' || question?.role !== 'user') return;
    if (mode === 'again' && !canRegenerate(question)) return;
    setRedoBusy(true);
    setRedoError(null);
    const r = await requestJson(`/api/conversations/${encodeURIComponent(conversationId)}/last-turn?message=${encodeURIComponent(last.savedId)}`, { method: 'DELETE' });
    setRedoBusy(false);
    if (!r.ok) {
      setRedoError(serverErrorText(r.body, REDO_FAILED));
      return;
    }
    const text = questionText(question.content);
    setMessages(prev => prev.slice(0, -2));
    if (mode === 'edit') {
      setInputMessage(text);
      textareaRef.current?.focus();
      return;
    }
    followBottom();
    // 질문 말풍선은 갱신 함수 밖에서 만든다 — 안에서 만들면 늦게 돌아 답 말풍선과 id가 겹칠 수 있었다(local-message-id.ts)
    const againMsg: Message = { id: localMessageId(), role: 'user', createdAt: new Date().toISOString(), content: text, attachments: question.attachments };
    setMessages(prev => [...prev, againMsg]);
    await sendTurn(
      { message: text, conversationId, images: [], attachmentIds: [], docTags: last.docTags ?? [], basisDate: last.basisDate ?? '' },
      [],
      last.documentsSkipped === true,
    );
  };

  /**
   * 답 바로 다듬기(2026-12-01) — 마지막 답을 '더 짧게'·'개조식으로' 등으로 다시 묻는다. 평범한 이어지는 질문과 같다
   * (같은 태그·기준일·일반 답변 여부). 입력창에 적던 글은 건드리지 않는다
   */
  const rewriteLastAnswer = async (prompt: string) => {
    const last = messages[messages.length - 1];
    if (isLoading || redoBusy || agentBlocked || !conversationId || last?.role !== 'assistant' || !last.savedId || last.error) return;
    followBottom();
    const rewriteMsg: Message = { id: localMessageId(), role: 'user', createdAt: new Date().toISOString(), content: prompt };
    setMessages(prev => [...prev.filter(m => !m.refusal), rewriteMsg]);
    await sendTurn(
      { message: prompt, conversationId, images: [], attachmentIds: [], docTags: last.docTags ?? [], basisDate: last.basisDate ?? '' },
      [],
      last.documentsSkipped === true,
    );
  };

  const sendTurn = async (
    req: TurnRequest,
    sentChips: Parameters<typeof fileAttach.restore>[0],
    skipDocuments: boolean,
  ) => {
    const assistantId = localMessageId();
    // 일반 답변으로 받은 응답에는 말풍선 위 표시를 단다
    const skipped = skipDocuments ? true : undefined;
    setIsLoading(true);
    setActiveTool(null);
    setStopError(null);
    setStreamCut(null);
    // 끊긴 답 불러오기 — 서버가 알려 준 대화·답 id, 오류 이벤트를 받았는지
    let metaConversation: string | null = req.conversationId ?? null;
    let metaMessage: string | null = null;
    let gotError = false;
    // 서버가 대화·답 id를 알렸다(meta) — 다시 보낼 때 그 대화로
    let started = false;
    const isApp = Boolean(selectedAgent.app_definition);
    const keepFailed = (failure: TurnFailure): boolean => {
      const ok = canRetryTurn(failure, { isApp, hasAttachments: req.attachmentIds.length > 0 });
      failedRequestRef.current = ok ? { req: retryRequest(req, started ? metaConversation : null), skipDocuments } : null;
      return ok;
    };
    let streamed = '';
    // 다른 탭에 가 있는 동안 끝나면 탭 제목으로 알린다(2026-11-30) — 'done'을 받았을 때만 완료, 그 밖(오류·거절·끊김)은 오류
    let finishedOk = false;

    const patchAssistant = (patch: Partial<Message>) =>
      setMessages(prev =>
        prev.map(m => (m.id === assistantId ? { ...m, ...patch } : m))
      );

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_id: selectedAgent.id,
          message: req.message,
          conversation_id: req.conversationId,
          images: req.images.length > 0 ? req.images : undefined,
          attachment_ids: req.attachmentIds.length > 0 ? req.attachmentIds : undefined,
          skip_documents: skipDocuments ? true : undefined,
          doc_tags: !skipDocuments && req.docTags.length > 0 ? req.docTags : undefined,
          basis_date: !skipDocuments && req.basisDate ? req.basisDate : undefined,
        }),
      });

      // 스트림 시작 전 실패는 JSON으로 돌아온다
      if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
        const result = await res.json().catch(() => null);
        if (result?.error?.code === DOCUMENTS_UNAVAILABLE_CODE) {
          // 대화도 첨부 묶기도 일어나지 않았다. 사용자 말풍선은 두고, 같은 요청을 단추로 다시 보낼 수 있게 쥐고 있는다.
          // 칩은 돌리지 않는다 - 입력창에도 칩이 있으면 같은 파일이 두 길로 나간다
          refusedRequestRef.current = req;
          setMessages(prev => [...prev, {
            id: assistantId, role: 'assistant', content: '',
            refusal: true,
            error: result.error.message || DOCUMENTS_UNAVAILABLE_MESSAGE,
          }]);
          return;
        }
        // 스트림이 시작되기 전에 거절됐다 - 올려 둔 파일은 서버에 안 묶인 채 있으니 칩을 돌려 다시 보낼 수 있게 한다
        fileAttach.restore(sentChips);
        // 로그인이 끝났다(2026-12-01, `session-ended.ts`) — 보낸 질문을 입력창에 되돌려(이 탭에 남는다) 다시 로그인한 뒤 보내게
        if (res.status === 401) {
          const restore = questionToRestore(inputRef.current, req.message);
          if (restore !== null) setInputMessage(restore);
          failedRequestRef.current = null;
          setMessages(prev => [...prev, {
            id: assistantId, role: 'assistant', content: '',
            error: sessionEndedText(result?.error?.message, restore !== null),
            sessionEnded: true,
          }]);
          return;
        }
        const retryable = keepFailed({ phase: 'rejected', status: res.status });
        setMessages(prev => [...prev, {
          id: assistantId, role: 'assistant', content: '',
          error: result?.error?.message || '오류가 발생했습니다.',
          ...(retryable ? { retryable } : {}),
        }]);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let pendingSources: RetrievedChunk[] | undefined;
      const collectedLinks: ToolLink[] = [];
      const collectedFiles: { id: string; file_name: string; size_bytes: number }[] = [];
      let bubbleShown = false;

      // 첫 텍스트가 도착하는 순간 말풍선을 만든다.
      // 그 전까지는 로딩 인디케이터가 계속 보인다.
      const showBubble = () => {
        bubbleShown = true;
        setIsLoading(false);
        setMessages(prev => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: streamed,
            sources: pendingSources,
            links: collectedLinks.length ? [...collectedLinks] : undefined,
            files: collectedFiles.length ? [...collectedFiles] : undefined,
            documentsSkipped: skipped,
            docTags: !skipped && req.docTags.length ? [...req.docTags] : undefined,
            basisDate: !skipped && req.basisDate ? req.basisDate : undefined,
          },
        ]);
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // SSE 이벤트는 빈 줄로 구분된다. 마지막 조각은 불완전할 수 있어 남겨둔다.
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const raw of events) {
          const eventLine = raw.split('\n').find(l => l.startsWith('event:'));
          const dataLine = raw.split('\n').find(l => l.startsWith('data:'));
          if (!eventLine || !dataLine) continue;

          const name = eventLine.slice(6).trim();
          let payload: any;
          try {
            payload = JSON.parse(dataLine.slice(5).trim());
          } catch {
            continue;
          }

          if (name === 'meta') {
            started = true;
            if (!req.conversationId && payload.conversation_id) {
              justCreatedRef.current = payload.conversation_id;
              onConversationCreated(payload.conversation_id);
              prevConvIdRef.current = payload.conversation_id;
            }
            const stopConversation = payload.conversation_id ?? req.conversationId;
            if (typeof stopConversation === 'string') metaConversation = stopConversation;
            if (typeof payload.message_id === 'string') metaMessage = payload.message_id;
            if (typeof payload.message_id === 'string' && typeof stopConversation === 'string' && !selectedAgent.app_definition) {
              stopTargetRef.current = { conversationId: stopConversation, messageId: payload.message_id };
              setStopState('ready');
            }
            if (payload.chunks?.length) {
              pendingSources = payload.chunks;
              if (bubbleShown) patchAssistant({ sources: payload.chunks });
            }
          } else if (name === 'delta') {
            streamed += payload.text;
            if (!bubbleShown) showBubble();
            else patchAssistant({ content: streamed });
          } else if (name === 'tool_start') {
            setActiveTool(payload.name);
          } else if (name === 'tool_end') {
            setActiveTool(null);
            for (const source of payload.sources ?? []) {
              if (!collectedLinks.some((l) => l.url === source.url)) collectedLinks.push(source);
            }
            if (bubbleShown && collectedLinks.length) {
              patchAssistant({ links: [...collectedLinks] });
            }
            for (const file of payload.files ?? []) {
              if (!collectedFiles.some((f) => f.id === file.id)) collectedFiles.push(file);
            }
            if (bubbleShown && collectedFiles.length) {
              patchAssistant({ files: [...collectedFiles] });
            }
          } else if (name === 'done') {
            finishedOk = true;
            // 멈춘 답(2026-11-28) — 글을 받기 전에 멈췄으면 그렇다고 적은 말풍선을 만든다(서버도 같은 글로 저장)
            if (payload.stopped === true) {
              if (!bubbleShown) { streamed = STOPPED_EMPTY_TEXT; showBubble(); }
              patchAssistant({ stopped: true });
            }
            // 앞 대화를 덜어 내고 답했다(2026-12-01)
            const dropped = readHistoryDropped(payload.history_dropped);
            if (bubbleShown && dropped) patchAssistant({ historyDropped: dropped });
            // 숫자 확인은 저장 뒤에 정해져 done에만 실린다. 대조할 답이 없으면 말풍선도 없다
            const unverified: unknown = payload.number_check?.unverified;
            // 저장된 답변 id — 이 답변을 바로 평가할 수 있다(저장에 실패했으면 오지 않는다)
            if (bubbleShown && typeof payload.message_id === 'string') patchAssistant({ savedId: payload.message_id, feedback: null });
            if (bubbleShown && Array.isArray(unverified) && unverified.length > 0) {
              patchAssistant({ numberCheck: unverified.map(String) });
            }
            // 문서를 다시 찾아 확인한 숫자(2026-11-08)
            const rechecked = readRechecked(payload.number_check?.rechecked);
            if (bubbleShown && rechecked.length > 0) patchAssistant({ numberRechecked: rechecked });
            // 날짜와 맞지 않는 요일(2026-12-13)
            const weekdays = readWeekdayCheck(payload.weekday_check);
            if (bubbleShown && weekdays.length > 0) patchAssistant({ weekdayCheck: weekdays });
          } else if (name === 'error') {
            gotError = true;
            const retryable = keepFailed({ phase: 'stream_error' });
            if (!bubbleShown) {
              setIsLoading(false);
              setMessages(prev => [...prev, {
                id: assistantId, role: 'assistant', content: streamed,
                links: collectedLinks.length ? [...collectedLinks] : undefined,
                files: collectedFiles.length ? [...collectedFiles] : undefined,
                documentsSkipped: skipped,
                error: payload.message || '오류가 발생했습니다.',
                ...(retryable ? { retryable } : {}),
              }]);
              bubbleShown = true;
            } else {
              patchAssistant({ error: payload.message || '오류가 발생했습니다.', ...(retryable ? { retryable } : {}) });
            }
          }
        }
      }

      // 글 없이 파일·링크만 있는 스트림은 delta가 없어 말풍선이 안 떴다 — 그러면 받은 파일을 볼 수 없다
      if (!bubbleShown && (collectedFiles.length > 0 || collectedLinks.length > 0)) showBubble();
      // 'done'도 'error'도 없이 읽기가 끝났다 — 프록시가 연결을 끊었다. 서버는 답을 끝까지 만들어 저장한다
      const cut = cutTarget({ done: finishedOk, error: gotError }, { conversationId: metaConversation, messageId: metaMessage });
      if (cut) {
        if (!bubbleShown) showBubble();
        patchAssistant({ error: STREAM_CUT_MESSAGE });
        setStreamCut({ ...cut, bubbleId: assistantId });
      }
    } catch {
      const cut = cutTarget({ done: finishedOk, error: gotError }, { conversationId: metaConversation, messageId: metaMessage });
      if (cut) setStreamCut({ ...cut, bubbleId: assistantId });
      // 끊긴 답은 불러오기 길이 따로 — 서버가 답을 이어 저장하므로 다시 보내면 턴이 두 번 쌓인다
      const retryable = !cut && !gotError && keepFailed({ phase: 'network' });
      setMessages(prev => {
        const exists = prev.some(m => m.id === assistantId);
        const errored: Message = {
          id: assistantId, role: 'assistant', content: cut ? streamed : '',
          error: cut ? STREAM_CUT_MESSAGE : '네트워크 오류가 발생했습니다.',
          ...(retryable ? { retryable } : {}),
        };
        return exists
          ? prev.map(m => (m.id === assistantId ? { ...m, error: errored.error, ...(retryable ? { retryable } : {}) } : m))
          : [...prev, errored];
      });
    } finally {
      setIsLoading(false);
      setActiveTool(null);
      setAttachmentsRefresh(n => n + 1);
      stopTargetRef.current = null;
      setStopState('idle');
      signalAnswerFinished(!finishedOk);
    }
  };

  /**
   * 답변 멈추기(2026-11-28) — 연결을 끊지 않고 서버에 멈춤을 알린다(끊으면 서버는 답을 끝까지 만들어 저장한다).
   * 서버가 1초 남짓 뒤에 받은 데까지 저장하고 `done`(stopped)으로 끝내면 위 읽기가 그대로 마무리한다
   */
  const stopAnswer = async () => {
    const target = stopTargetRef.current;
    if (!target || stopState !== 'ready') return;
    setStopState('stopping');
    setStopError(null);
    const r = await requestJson(`/api/conversations/${encodeURIComponent(target.conversationId)}/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: target.messageId }),
    });
    if (!r.ok && stopTargetRef.current === target) {
      setStopError(serverErrorText(r.body, STOP_FAILED));
      setStopState('ready');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !isImeComposing(e)) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // 첫 화면에서 적은 질문은 이 화면이 열리면 한 번만 보낸다 — 입력창에 넣은 뒤 그 글이 들어간 다음 그림에서 보낸다
  const initialSentRef = useRef(false);
  const [autoSend, setAutoSend] = useState(false);
  useEffect(() => {
    if (initialSentRef.current || !initialMessage?.trim() || conversationId) return;
    initialSentRef.current = true;
    setInputMessage(initialMessage.trim());
    setAutoSend(true);
  }, [initialMessage, conversationId]);
  useEffect(() => {
    if (!autoSend || !inputMessage.trim()) return;
    setAutoSend(false);
    void handleSendMessage();
    // handleSendMessage는 그림마다 새로 만들어진다 — 입력이 들어간 그 그림의 것을 한 번만 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSend, inputMessage]);

  const canAttachAnything = canAttachImages || canAttachFiles;
  const attachLabel = canAttachFiles ? (canAttachImages ? '파일·이미지 첨부' : '파일 첨부') : '이미지 첨부';
  const attachTitle = canAttachFiles
    ? `${canAttachImages ? `이미지 (최대 ${MAX_CHAT_IMAGES}장)와 ` : ''}엑셀·한글·PDF 등 파일 첨부 (최대 ${MAX_ATTACHMENTS_PER_SEND}개) — 화면에 끌어 놓거나 Ctrl+V로 붙여도 됩니다`
    : `이미지 첨부 (최대 ${MAX_CHAT_IMAGES}장)`;
  const bg = pickBg(selectedAgent.name);
  // 이 비서가 쓸 수 있는 외부 도구. 이름은 connector-labels.ts 한 곳에서 온다.
  const connectorNames = connectorIdsOf(selectedAgent.capabilities).map(connectorShortLabel);

  return (
    <div className={`relative flex flex-col h-full ${openSource ? SOURCE_DOCK_PAD_CLASS : ''}`} {...dropHandlers}>
      {dragActive && (
        <div aria-hidden className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-ws-accent bg-white/80 text-sm font-semibold text-ws-accent-text">
          {canAttachAnything ? '여기에 놓으면 첨부합니다' : '이 비서는 파일·사진을 받지 않습니다'}
        </div>
      )}
      {/* 헤더 */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-100 bg-white flex-shrink-0">
        <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center text-white text-sm font-bold flex-shrink-0`}>
          {selectedAgent.icon ?? selectedAgent.name.slice(0, 1)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900 leading-tight">{selectedAgent.name}</p>
          {selectedAgent.description && (
            <p className="text-xs text-slate-400 truncate">{selectedAgent.description}</p>
          )}
        </div>
        <button
          onClick={onChangeAgent}
          className="flex-shrink-0 text-xs text-ws-accent hover:text-ws-accent-text font-semibold px-2.5 py-1 rounded-lg hover:bg-ws-accent-soft transition-colors"
        >
          다른 비서 선택
        </button>
      </div>

      {/* 민감정보 안내.
          공공기관은 주민등록번호·연락처가 담긴 공문과 명단을 상시 다룬다.
          하단 AI 고지와 별개로, 무엇을 넣기 **전에** 보여야 뜻이 있다. */}
      <div className="px-5 pt-3 bg-[#F7F8FC] flex-shrink-0">
        <div className="flex items-start gap-2 bg-ws-accent/5 border border-ws-accent/10 rounded-xl px-3.5 py-2.5">
          <svg className="w-4 h-4 text-ws-accent flex-shrink-0 mt-px" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M5 19h14a2 2 0 001.84-2.75L13.74 4a2 2 0 00-3.48 0l-7.1 12.25A2 2 0 004.99 19z" />
          </svg>
          <p className="text-xs text-slate-600 leading-relaxed">
            <span className="font-semibold text-slate-800">{selectedAgent.name}</span>와(과) 일합니다.
            주민등록번호·연락처 등 개인정보는 지우고 입력·업로드해주세요.
          </p>
        </div>
      </div>

      {/* 메시지 영역 */}
      <div
        className="flex-1 overflow-y-auto px-5 pt-3 pb-5 space-y-1 bg-[#F7F8FC]"
        onScroll={(e) => {
          const near = isNearBottom(e.currentTarget);
          followRef.current = near;
          setAwayFromBottom(!near);
        }}
      >
        {loadingConv ? (
          <div className="flex items-center justify-center h-full">
            <div className="w-5 h-5 border-2 border-ws-accent-text border-t-transparent rounded-full animate-spin" />
          </div>
        ) : convLoadError ? (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 pb-10 text-center">
            <p className="text-sm text-slate-600">{convLoadError}</p>
            {convLoadError === CONV_LOAD_FAILED && (
              <button
                type="button"
                onClick={() => { prevConvIdRef.current = null; setConvReload(n => n + 1); }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-ws-accent-text"
              >
                다시 불러오기
              </button>
            )}
          </div>
        ) : messages.length === 0 ? (
          // 아이콘과 이름만 띄우면 무엇을 넣어야 하는지 알 수 없다.
          // 비서마다 필요한 입력이 달라(공문은 내용, 회의록은 녹취) 여기서 알린다.
          <div className="flex flex-col items-center justify-center h-full pb-10">
            <div className="w-full max-w-xl">
              <div className="flex flex-col items-center text-center gap-3">
                <div className={`w-14 h-14 rounded-2xl ${bg} flex items-center justify-center text-white text-2xl font-bold shadow-lg`}>
                  {selectedAgent.icon ?? selectedAgent.name.slice(0, 1)}
                </div>
                <p className="text-base font-semibold text-slate-800">{selectedAgent.name}</p>
              </div>

              <div className="mt-4 bg-white border border-slate-200 rounded-2xl px-5 py-4 text-sm text-slate-600 leading-relaxed">
                {selectedAgent.description || '무엇이든 질문해보세요.'}

                {/* 관리자가 적어 둔 사용 방법 (0025).
                    비서마다 필요한 입력이 다르다 — 공문은 주요 내용, 회의록은
                    녹취 전문. 설명 한 줄로는 그걸 담을 수 없다. */}
                {selectedAgent.usage_guide && (
                  <p className="mt-3 pt-3 border-t border-slate-100 text-slate-700 whitespace-pre-line">
                    {selectedAgent.usage_guide}
                  </p>
                )}

                {connectorNames.length > 0 && (
                  <p className="mt-2.5 text-slate-500">
                    필요하면 <span className="font-semibold text-slate-700">{connectorNames.join(' · ')}</span>
                    에서 자료를 찾아 근거와 함께 답합니다.
                  </p>
                )}
              </div>

              {/* 대화 시작 예시. 빈 화면 앞에서 첫 문장을 못 쓰는 경우가 많다.
                  누르면 입력창에 채우고 **보내지는 않는다** — 담당자가 자기
                  상황에 맞게 고쳐 써야 하기 때문이다. */}
              {(selectedAgent.starter_prompts ?? []).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 justify-center">
                  {(selectedAgent.starter_prompts ?? []).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        setInputMessage(prompt);
                        textareaRef.current?.focus();
                      }}
                      className="text-xs text-slate-600 bg-white border border-slate-200 hover:border-ws-accent hover:text-ws-accent rounded-full px-3 py-1.5 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          messages.map((msg, index) => {
            const divider = dayDivider(lastKnownTime(messages, index), msg.createdAt);
            const askedAt = msg.role === 'user' ? messageTime(msg.createdAt) : null;
            return (
            <div key={msg.id} id={jumpDomId(msg.id)} className={jumpTarget === msg.id ? 'rounded-xl ring-2 ring-amber-300 ring-offset-4 transition-shadow' : undefined}>
            {divider && (
              <div className="my-3 flex items-center gap-3 text-[11px] text-slate-400" role="separator">
                <span className="h-px flex-1 bg-slate-200" />
                <span>{divider}</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            )}
            <MessageBubble
              role={msg.role}
              content={msg.content}
              imagePreviews={msg.imagePreviews}
              attachments={msg.attachments}
              sources={msg.sources}
              links={msg.links}
              files={msg.files}
              numberCheck={msg.numberCheck}
              numberRechecked={msg.numberRechecked}
              weekdayCheck={msg.weekdayCheck}
              documentsSkipped={msg.documentsSkipped}
              docTags={msg.docTags}
              basisDate={msg.basisDate}
              stopped={msg.stopped}
              historyDropped={msg.historyDropped}
              badge={msg.appDraft ? APP_DRAFT_BADGE : undefined}
              refusal={msg.refusal}
              refusalDisabled={isLoading}
              onRetry={() => void resendRefused(false)}
              onSkipDocuments={() => void resendRefused(true)}
              onOpenSource={setOpenSource}
              onQuote={msg.role === 'assistant' && !msg.error && !msg.refusal ? quoteIntoInput : undefined}
              error={msg.error}
            />
            {askedAt && <p className="-mt-4 mb-4 pr-12 text-right text-[11px] text-slate-400">{askedAt}</p>}
            {msg.role === 'assistant' && msg.sessionEnded && index === messages.length - 1 && (
              <div className="-mt-2 mb-4 pl-10">
                <a href="/login" className="inline-block whitespace-nowrap rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 hover:border-ws-accent hover:text-ws-accent-text">{LOGIN_AGAIN_LABEL}</a>
              </div>
            )}
            {msg.role === 'assistant' && msg.retryable && msg.error && index === messages.length - 1 && (
              <div className="-mt-2 mb-4 pl-10">
                <button type="button" disabled={isLoading || agentBlocked} onClick={() => void retryFailed(msg.id)} className="whitespace-nowrap rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-40">{RETRY_TURN_LABEL}</button>
              </div>
            )}
            {msg.role === 'assistant' && msg.savedId && msg.content && !msg.error && !msg.refusal && <AnswerFeedback messageId={msg.savedId} initial={msg.feedback ?? null} />}
            {/* 마지막 답변 다시 받기·질문 고쳐 묻기(2026-11-28) — 앱 실행 결과는 앱 화면에서 다시 실행 */}
            {conversationId && index === messages.length - 1 && index > 0 && msg.role === 'assistant' && msg.savedId && !msg.refusal && !msg.appSteps && !msg.appDraft && messages[index - 1].role === 'user' && !messages[index - 1].appInputs && (
              <div className="ml-10 mt-1 flex flex-wrap items-center gap-3 text-xs">
                <button type="button" disabled={isLoading || redoBusy || agentBlocked || !canRegenerate(messages[index - 1])} title={canRegenerate(messages[index - 1]) ? '이 답을 지우고 같은 질문으로 다시 받습니다' : '사진은 저장하지 않아 다시 받을 수 없습니다 — 질문 고쳐 묻기로 사진을 다시 붙여 주세요'} onClick={() => void redoLastTurn('again')} className="whitespace-nowrap text-slate-500 hover:text-ws-accent-text disabled:opacity-40">↻ 답변 다시 받기</button>
                <button type="button" disabled={isLoading || redoBusy || agentBlocked} title="이 질문과 답을 지우고 질문을 입력창에 되돌립니다" onClick={() => void redoLastTurn('edit')} className="whitespace-nowrap text-slate-500 hover:text-ws-accent-text disabled:opacity-40">✎ 질문 고쳐 묻기</button>
                {msg.content && !msg.error && (
                  <span className="flex flex-wrap items-center gap-1.5" title={ANSWER_REWRITE_HINT}>
                    <span className="text-slate-400">다듬기</span>
                    {ANSWER_REWRITES.map((r) => (
                      <button key={r.key} type="button" disabled={isLoading || redoBusy || agentBlocked} onClick={() => void rewriteLastAnswer(r.prompt)} className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-600 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-40">{r.label}</button>
                    ))}
                  </span>
                )}
                {msg.content && !msg.error && !(followUps?.messageId === msg.savedId && followUps.questions.length > 0) && (
                  <button type="button" disabled={isLoading || redoBusy || agentBlocked || followUpFlight.running !== null} title={FOLLOW_UP_BUTTON_HINT} onClick={() => void loadFollowUps(msg.savedId as string)} className="whitespace-nowrap text-slate-500 hover:text-ws-accent-text disabled:opacity-40">
                    {followUpFlight.running !== null ? '질문을 만드는 중…' : FOLLOW_UP_BUTTON_LABEL}
                  </button>
                )}
                {redoBusy && <span role="status" className="text-slate-400">지우는 중…</span>}
                {redoError && <span role="alert" className="text-red-600">{redoError}</span>}
              </div>
            )}
            {/* 이어 물을 질문(2026-12-24) — 누르면 입력창에만 넣는다(보내지 않음). 마지막 답에만 */}
            {index === messages.length - 1 && msg.role === 'assistant' && msg.savedId && followUps?.messageId === msg.savedId && (
              <div className="ml-10">
                <FollowUpChips questions={followUps.questions} disabled={isLoading} onPick={(q) => { setInputMessage((cur) => fillFollowUp(cur, q)); textareaRef.current?.focus(); }} />
                {followUps.note && <p role="status" className="mt-1 text-xs text-slate-500">{followUps.note}</p>}
              </div>
            )}
            {msg.role === 'assistant' && msg.savedId && msg.content && !msg.error && !msg.refusal && (
              <AnswerRevision
                key={`revise-${msg.savedId}`}
                messageId={msg.savedId}
                initial={msg.revision ?? null}
                eligible={revisionEligibility(
                  { number_check: { unverified: msg.numberCheck }, chunks: msg.sources, links: msg.links, documents_skipped: msg.documentsSkipped, app_steps: msg.appSteps },
                  { attachments: messages[index - 1]?.role === 'user' ? messages[index - 1].attachments : undefined }
                ).ok}
                onOpenSource={setOpenSource}
                onRevised={(revision) => setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, revision } : m)))}
              />
            )}
            {msg.appSteps && <AppStepResults steps={msg.appSteps} />}
            {conversationId && msg.role === 'assistant' && !msg.appDraft && <AppResumeLink agentId={selectedAgent.id} conversationId={conversationId} messageId={msg.id} steps={msg.appSteps} inputs={msg.appInputs} />}
            {/* 긴 답을 보고서 보기로(2026-12-25) — 제목이 셋 이상인 저장된 답·끝난 앱 결과. 흘러나오는 중·오류·거절 안내에는 없다 */}
            {conversationId && msg.role === 'assistant' && msg.content && !msg.error && !msg.refusal && (msg.savedId || /^[0-9a-f-]{36}$/i.test(msg.id)) && !(isLoading && index === messages.length - 1) && (
              <ReportViewButton key={`report-${msg.id}`} content={msg.content} />
            )}
            {/* 일반 대화 답변도 한글 파일로(2026-11-23) — 앱 결과는 아래 큰 칸, 그 밖의 저장된 답은 작은 단추 */}
            {conversationId && msg.role === 'assistant' && msg.savedId && msg.content && !msg.error && !msg.refusal && !(selectedAgent.app_definition || msg.appSteps) && (
              <AnswerExport key={`export-${msg.savedId}`} conversationId={conversationId} messageId={msg.savedId} content={msg.content} revision={msg.revision ?? null} />
            )}
            {conversationId && msg.role === 'assistant' && /^[0-9a-f-]{36}$/i.test(msg.id) && msg.content && (selectedAgent.app_definition || msg.appSteps) && appStepsCompleted(msg.appSteps) && <AppResultExport conversationId={conversationId} messageId={msg.id} content={msg.content} defaultTemplateId={(selectedAgent.app_definition as { exportTemplateId?: string } | null | undefined)?.exportTemplateId} />}
            </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex justify-start mb-4">
            <div className="flex items-center gap-3">
              <div className={`w-7 h-7 rounded-lg ${bg} flex items-center justify-center text-white text-xs font-bold flex-shrink-0`}>
                {selectedAgent.icon ?? selectedAgent.name.slice(0, 1)}
              </div>
              <div className="bg-white px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm">
                <div className="flex gap-2 items-center">
                  <div className="flex gap-1.5 items-center">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  {activeTool && (
                    <span className="text-xs text-slate-500">{toolLabel(activeTool)}...</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
        {awayFromBottom && messages.length > 0 && !loadingConv && (
          <div className="sticky bottom-3 h-0 flex justify-center">
            <button
              type="button"
              onClick={() => { followBottom(); messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }}
              className="-translate-y-full rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-ws-accent-text shadow-md hover:bg-slate-50 whitespace-nowrap"
            >
              {jumpLabel(isLoading)}
            </button>
          </div>
        )}
      </div>

      {/* 입력 영역 */}
      <div className="px-5 py-4 bg-white border-t border-slate-100 flex-shrink-0">
        {/* 대화가 이어진 뒤에만 알린다. 첫 화면에서는 잔소리가 된다. */}
        {messages.length > 0 && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onChangeAgent}
              className="text-xs font-semibold text-ws-accent border border-ws-accent/20 hover:bg-ws-accent/5 rounded-lg px-2.5 py-1.5 transition-colors"
            >
              다른 비서와 새 대화
            </button>
            <button
              type="button"
              onClick={() => void copyWholeConversation()}
              disabled={isLoading}
              title="질문·답·참고 자료를 한 번에 복사합니다 — 한글·메일에 서식 그대로 붙습니다"
              className="whitespace-nowrap text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-40"
            >
              대화 전체 복사
            </button>
            {copyAllNote && <span role="status" className="text-[11px] text-slate-500">{copyAllNote}</span>}
            <span className="text-[11px] text-slate-400 leading-relaxed">
              앞 질문과 이어지지 않는 내용은 새 대화로 물어야 정확합니다.
            </span>
          </div>
        )}

        {imageError && (
          <p className="mb-2 text-xs text-red-600">{imageError}</p>
        )}
        {fileAttach.notice && (
          <p role="alert" className="mb-2 text-xs text-red-600">{fileAttach.notice}</p>
        )}

        {messages.some((m) => m.appDraft) && (
          <p role="note" className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{APP_DRAFT_FOLLOWUP_NOTE}</p>
        )}
        {canAttachFiles && conversationId && (
          <ConversationAttachments conversationId={conversationId} refreshKey={attachmentsRefresh} />
        )}
        {agentBlocked && (
          <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="flex-1">{AGENT_UNUSABLE_NOTE}</span>
            <button type="button" onClick={onChangeAgent} className="whitespace-nowrap rounded-full border border-amber-300 bg-white px-3 py-0.5 text-amber-900 hover:bg-amber-100">다른 비서 고르기</button>
          </div>
        )}
        {/* 도구 칸(2026-12-25) — 문서 좁히기·적용 기준일·지난 파일·문구·지침을 '도구' 단추 하나로. 접혀 있어도 고른 것은 아래 표시로 남는다 */}
        {/* 접어도 없애지 않고 가린다 — 적던 문구 이름·지침 초안이 남고, 태그는 비서마다 한 번만 읽는다 */}
        {(
          <div id="chat-tools" role="group" aria-label="도구" hidden={!toolsOpen} className="mb-2 rounded-xl border border-slate-200 bg-white px-3 pt-2">
            {canFilterDocs && <DocTagFilter key={selectedAgent.id} agentId={selectedAgent.id} value={docTags} onChange={setDocTags} disabled={isLoading} />}
            {canFilterDocs && (
              <label className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>적용 기준일</span>
                <input type="date" aria-label="적용 기준일" value={basisDate} min="1948-01-01" max="2100-12-31" disabled={isLoading} onChange={(e) => setBasisDate(e.target.value)} className="rounded border border-slate-300 px-1 py-0.5" />
                {basisDate ? <button type="button" onClick={() => setBasisDate('')} className="underline">오늘 기준으로</button> : <span className="text-slate-400">비우면 오늘 시행 중인 판으로 찾습니다</span>}
              </label>
            )}
            <div className="mb-2 flex flex-wrap items-center gap-1">
              {canAttachFiles && <ReusableFilePicker disabled={isLoading} onPick={fileAttach.addReused} />}
              <SavedPromptPicker disabled={false} current={inputMessage} onPick={(body) => { setInputMessage((cur) => insertPrompt(cur, body)); textareaRef.current?.focus(); }} />
              {!selectedAgent.app_definition && <ChatInstructionsButton onActiveChange={setInstructionsActive} />}
            </div>
          </div>
        )}
        {/* 도구 칸 끝 */}
        {!toolsOpen && toolChips.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
            {toolChips.map((c) => (
              <span key={c.kind} className="inline-flex max-w-full items-center gap-1 rounded-full border border-ws-accent/20 bg-ws-accent/5 px-2.5 py-0.5 text-slate-700">
                <span className="truncate">{c.text}</span>
                {c.kind !== 'instructions' && <button type="button" disabled={isLoading} aria-label={`${c.text} 지우기`} onClick={() => (c.kind === 'tags' ? setDocTags([]) : setBasisDate(''))} className="text-slate-500 hover:text-slate-900 disabled:opacity-40">✕</button>}
              </span>
            ))}
          </div>
        )}
        <PendingFileChips chips={fileAttach.chips} onRemove={fileAttach.remove} />

        {pendingImages.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {pendingImages.map((item, index) => (
              <div key={item.preview} className="relative group">
                {/* next/image는 blob URL을 다루지 않는다 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.preview}
                  alt={`첨부 이미지 ${index + 1}`}
                  className="w-16 h-16 object-cover rounded-lg border border-slate-200"
                />
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  aria-label={`첨부 이미지 ${index + 1} 제거`}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-700 text-white text-xs flex items-center justify-center hover:bg-slate-900"
                >
                  ×
                </button>
              </div>
            ))}
            {/* 다음 턴에 왜 "아까 그 사진"이 안 되는지 미리 알린다 */}
            <p className="w-full text-[11px] text-slate-400">
              이미지는 이번 질문에만 전달됩니다. 다음 질문에서 다시 보려면 새로 첨부하세요.
            </p>
          </div>
        )}

        {canAttachAnything && (
          <input
            ref={fileInputRef}
            type="file"
            accept={[
              ...(canAttachImages ? [IMAGE_ACCEPT_ATTRIBUTE] : []),
              ...(canAttachFiles ? [ATTACHMENT_ACCEPT] : []),
            ].join(',')}
            multiple
            className="hidden"
            onChange={e => {
              if (e.target.files) handlePicked(e.target.files);
              // 같은 파일을 다시 고를 수 있게 비운다
              e.target.value = '';
            }}
          />
        )}

        {(stopState !== 'idle' || stopError) && (
          <div className="mb-2 flex flex-wrap items-center justify-center gap-2 text-xs">
            {stopState !== 'idle' && (
              <button type="button" onClick={() => void stopAnswer()} disabled={stopState === 'stopping'} className="whitespace-nowrap rounded-full border border-slate-300 bg-white px-3 py-1 text-slate-700 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-60">
                {stopState === 'stopping' ? '멈추는 중…' : '■ 답변 멈추기'}
              </button>
            )}
            {stopError && <span role="alert" className="text-red-600">{stopError}</span>}
          </div>
        )}
        <div className="flex items-end gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 focus-within:border-ws-accent focus-within:ring-2 focus-within:ring-ws-accent/10 transition-all">
          {canAttachAnything && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading || preparingImages}
              aria-label={attachLabel}
              title={attachTitle}
              className="flex-shrink-0 w-8 h-8 rounded-lg text-slate-500 hover:text-ws-accent hover:bg-white disabled:text-slate-300 disabled:hover:bg-transparent disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            >
              {preparingImages ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              )}
            </button>
          )}
          <button
            type="button"
            aria-expanded={toolsOpen}
            aria-controls="chat-tools"
            aria-label={toolChips.length > 0 ? `도구 — 고른 것 ${toolChips.length}개` : '도구'}
            onClick={() => setToolsOpen((v) => !v)}
            title="문서 좁히기·적용 기준일·지난 파일·자주 쓰는 문구·내 답변 지침"
            className={`h-8 flex-shrink-0 whitespace-nowrap rounded-lg px-2 text-xs font-medium hover:bg-white hover:text-ws-accent ${toolsOpen ? 'bg-white text-ws-accent' : 'text-slate-500'}`}
          >
            도구{toolChips.length > 0 ? ` ${toolChips.length}` : ''}
          </button>
          <textarea
            ref={textareaRef}
            value={inputMessage}
            onChange={e => setInputMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            // 화면 캡처를 Ctrl+V로 붙이면 사진으로 첨부한다(글이 함께 오면 글로 — 엑셀 칸 복사)
            onPaste={e => {
              const files = pastedFiles(e.clipboardData);
              if (files.length === 0) return;
              e.preventDefault();
              attachFromOutside(files);
            }}
            // 답을 받는 동안에도 다음 질문을 적어 둔다(2026-12-01) — 보내기만 막는다(단추·Enter 모두 `isLoading`에서 멈춤)
            placeholder={agentBlocked ? AGENT_UNUSABLE_PLACEHOLDER : isLoading ? ANSWER_WAIT_PLACEHOLDER : `${selectedAgent.name}에게 질문하세요...`}
            disabled={agentBlocked}
            rows={1}
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 resize-none focus:outline-none leading-relaxed"
            style={{ minHeight: '24px', maxHeight: '140px' }}
          />
          <button
            onClick={handleSendMessage}
            disabled={
              (!inputMessage.trim() && pendingImages.length === 0 && fileAttach.readyIds.length === 0) ||
              isLoading ||
              preparingImages ||
              fileAttach.busy ||
              questionTooLong ||
              agentBlocked
            }
            className="flex-shrink-0 w-9 h-9 rounded-xl bg-ws-accent hover:bg-ws-accent-hover disabled:bg-slate-200 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors"
          >
            {isLoading ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            )}
          </button>
        </div>
        <div className="flex items-center justify-center gap-3 mt-2 flex-wrap">
          {/* 비서의 모델(결정 2). 고를 수 없고 보여주기만 한다. 서버와 같은 규칙으로
              정한다 — 기관 허용 목록에 없으면 목록의 첫 번째(기본 모델)로 돈다. */}
          {models.length > 0 && selectedAgent && (
            <span className="text-xs text-slate-400" title={(models.find((m) => m.id === selectedAgent.model_id) ?? models[0]).note}>
              모델 {(models.find((m) => m.id === selectedAgent.model_id) ?? models[0]).label}
            </span>
          )}
          {questionChars >= QUESTION_COUNT_FROM && (
            <p className={`text-xs ${questionTooLong ? 'text-red-600' : 'text-slate-500'}`} role={questionTooLong ? 'alert' : undefined}>
              {questionTooLong ? questionTooLongMessage(questionChars) : `${questionChars.toLocaleString('ko-KR')} / ${QUESTION_MAX_CHARS.toLocaleString('ko-KR')}자`}
            </p>
          )}
          {/* 긴 글을 파일로 붙이기(2026-12-01) — 메모장에 저장해 다시 올리지 않게 입력창의 글을 TXT 첨부로 바꾼다 */}
          {questionTooLong && canAttachFiles && (
            <button type="button" disabled={isLoading || fileAttach.busy} onClick={pasteAsFile} className="whitespace-nowrap rounded-full border border-slate-300 bg-white px-3 py-0.5 text-xs text-slate-700 hover:border-ws-accent hover:text-ws-accent-text disabled:opacity-40">{PASTE_AS_FILE_LABEL}</button>
          )}
          <p className="text-xs text-slate-400">Enter로 전송 · Shift+Enter로 줄바꿈</p>
        </div>
        {/* AI 고지. senGPT도 명시하고 있고 공공기관 배포에서는 사실상 필수다.
            생성 결과를 그대로 결재에 올리면 안 된다는 것을 화면이 계속 알려야 한다. */}
        <p className="text-[11px] text-slate-400 mt-1 text-center px-4">{branding.aiNotice}</p>
      </div>
      <SourcePanel source={openSource} onClose={closeSource} />
    </div>
  );
}
