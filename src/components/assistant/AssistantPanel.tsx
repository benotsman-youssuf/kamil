import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { useChat } from "@ai-sdk/react";
import { useHold } from "@anaarsonist/ruido/react";
import { DefaultChatTransport } from "ai";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import type { Editor } from "@tiptap/core";
import {
  ArrowUp,
  Check,
  CircleAlert,
  CircleCheck,
  History,
  LoaderCircle,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PRESENT_VERSES_TOOL } from "@/lib/assistant";
import {
  buildSessionMemory,
  getPresentVerses,
  getRecentMessagesForRequest,
  getUserText,
} from "@/lib/chat-memory";
import {
  createChatId,
  deleteChatRecord,
  listChats,
  saveChatMessages,
} from "@/lib/chat-history";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { useLocalQuran } from "./useLocalQuran";

const SUGGESTIONS = ["آيات عن الصبر", "آيات عن العلم", "آيات عن الرحمة"];

const TOOL_COPY: Record<
  string,
  { running: string; done: string; failed: string }
> = {
  fetch_grounding_rules: {
    running: "قراءة قواعد التوثيق",
    done: "تمت قراءة قواعد التوثيق",
    failed: "تعذرت قراءة قواعد التوثيق",
  },
  search_quran: {
    running: "البحث في المصحف",
    done: "تم البحث في المصحف",
    failed: "تعذر البحث في المصحف",
  },
  search_translation: {
    running: "البحث في الترجمات",
    done: "تم البحث في الترجمات",
    failed: "تعذر البحث في الترجمات",
  },
  search_tafsir: {
    running: "البحث في التفاسير",
    done: "تم البحث في التفاسير",
    failed: "تعذر البحث في التفاسير",
  },
  fetch_quran: {
    running: "جلب النص القرآني",
    done: "تم جلب النص القرآني",
    failed: "تعذر جلب النص القرآني",
  },
  fetch_translation: {
    running: "جلب الترجمة",
    done: "تم جلب الترجمة",
    failed: "تعذر جلب الترجمة",
  },
  fetch_tafsir: {
    running: "جلب التفسير",
    done: "تم جلب التفسير",
    failed: "تعذر جلب التفسير",
  },
  list_editions: {
    running: "استعراض الإصدارات",
    done: "تم استعراض الإصدارات",
    failed: "تعذر استعراض الإصدارات",
  },
  fetch_quran_metadata: {
    running: "جلب معلومات السورة",
    done: "تم جلب معلومات السورة",
    failed: "تعذر جلب معلومات السورة",
  },
  [PRESENT_VERSES_TOOL]: {
    running: "تجهيز الاقتراحات",
    done: "تم تجهيز الاقتراحات",
    failed: "تعذر تجهيز الاقتراحات",
  },
};

const DEFAULT_TOOL_COPY = {
  running: "أداة Quran MCP",
  done: "تم تنفيذ أداة Quran MCP",
  failed: "تعذر تنفيذ أداة Quran MCP",
};

interface ChatSession {
  id: string;
  revision: number;
  initialMessages: UIMessage[];
}

interface AssistantPanelProps {
  editor: Editor;
  onClose: () => void;
}

function formatRelativeTime(iso: string): string {
  const timestamp = new Date(iso).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "الآن";
  if (minutes < 60) return `قبل ${minutes} د`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `قبل ${hours} س`;
  const days = Math.floor(hours / 24);
  if (days <= 7) return `قبل ${days} ي`;
  return new Date(timestamp).toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "short",
  });
}

function getAssistantErrorMessage(error: Error | undefined): string {
  const fallback =
    "تعذر الاتصال بالمساعد. تحقق من المفتاح والاتصال ثم حاول مجددًا.";
  const raw = error?.message?.trim() ?? "";
  if (!raw) return fallback;

  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === "string") {
        const messages: Record<string, string> = {
          missing_api_key:
            "أضف مفتاح Google Gemini من الإعدادات لبدء استخدام المساعد.",
          invalid_messages:
            "تعذر فهم الرسالة السابقة. ابدأ محادثة جديدة وحاول مجددًا.",
          mcp_unavailable:
            "تعذر الوصول إلى مصدر الآيات (Quran MCP) من الخادم. حاول مجددًا بعد قليل.",
          assistant_unavailable:
            "تعذر تجهيز طلب المساعد الآن. حاول مجددًا بعد قليل.",
        };
        if (messages[parsed.error]) return messages[parsed.error];
      }
    } catch {
      // Fall through to the generic/localized message handling below.
    }
  }

  if (/[\u0600-\u06FF]/.test(raw)) return raw;
  return fallback;
}

type ToolStepStatus = "active" | "done" | "error";

interface ToolStep {
  key: string;
  name: string;
  label: string;
  detail: string;
  status: ToolStepStatus;
}

function summarizeToolInput(name: string, input: unknown): string {
  if (name === "fetch_grounding_rules") {
    return "التحقق من قواعد التوثيق الإلزامية";
  }
  if (!input || typeof input !== "object") {
    return `Quran MCP • ${(TOOL_COPY[name] ?? DEFAULT_TOOL_COPY).running}`;
  }
  const record = input as Record<string, unknown>;
  const query = typeof record.query === "string" ? record.query.trim() : "";
  if (query) return `استعلام: ${query}`;
  let ayahs = "";
  if (typeof record.ayahs === "string") ayahs = record.ayahs;
  else if (Array.isArray(record.ayahs)) {
    ayahs = record.ayahs
      .filter((item): item is string => typeof item === "string")
      .join(", ");
  }
  if (ayahs) return `الآيات: ${ayahs}`;
  if (name === "list_editions") {
    const editionType = record.edition_type;
    if (typeof editionType === "string") return `النوع: ${editionType}`;
    if (Array.isArray(editionType)) {
      const types = editionType.filter(
        (item): item is string => typeof item === "string"
      );
      if (types.length > 0) return `النوع: ${types.join(", ")}`;
    }
  }
  if (name === PRESENT_VERSES_TOOL) {
    if (Array.isArray(record.verses)) {
      return `${record.verses.length} آية مقترحة`;
    }
    return "تجهيز قائمة الآيات";
  }
  if (name === "fetch_quran_metadata") {
    const parts = ["surah", "ayah", "juz", "page"]
      .map((key) =>
        typeof record[key] === "number" ? `${key}: ${record[key]}` : ""
      )
      .filter(Boolean);
    if (parts.length > 0) return parts.join(" • ");
  }
  return `Quran MCP • ${(TOOL_COPY[name] ?? DEFAULT_TOOL_COPY).running}`;
}

function getToolSteps(message?: UIMessage): ToolStep[] {
  if (!message) return [];
  const steps: ToolStep[] = [];
  message.parts.forEach((part, index) => {
    let name: string | null = null;
    let input: unknown = null;
    let state: string | undefined;
    let errorText: string | undefined;
    if (part.type.startsWith("tool-")) {
      name = part.type.slice(5);
      const record = part as {
        input?: unknown;
        state?: string;
        errorText?: string;
      };
      input = record.input;
      state = record.state;
      errorText = record.errorText;
    } else if (part.type === "dynamic-tool") {
      const record = part as {
        toolName?: string;
        input?: unknown;
        state?: string;
        errorText?: string;
      };
      name = record.toolName ?? null;
      input = record.input;
      state = record.state;
      errorText = record.errorText;
    }
    if (!name) return;

    const failed =
      state === "output-error" ||
      (Boolean(errorText) &&
        state !== "input-streaming" &&
        state !== "input-available" &&
        state !== "output-available");
    const status: ToolStepStatus = failed
      ? "error"
      : state === "output-available"
        ? "done"
        : "active";
    const copy = TOOL_COPY[name] ?? DEFAULT_TOOL_COPY;
    steps.push({
      key: `${name}-${index}`,
      name,
      label:
        status === "error"
          ? copy.failed
          : status === "done"
            ? copy.done
            : copy.running,
      detail: failed
        ? (errorText ?? "تعذر تنفيذ الخطوة").slice(0, 120)
        : summarizeToolInput(name, input),
      status,
    });
  });
  return steps;
}

function Avatar({
  size = 24,
  pulse = false,
}: {
  size?: number;
  pulse?: boolean;
}) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-[8px] bg-[var(--surface-2)] text-[var(--ink-2)] ${
        pulse ? "assistant-avatar-pulse" : ""
      }`}
      style={{ width: size, height: size }}
    >
      <Sparkles style={{ width: size * 0.54, height: size * 0.54 }} />
    </div>
  );
}

function SearchingBubble({ message }: { message?: UIMessage }) {
  const steps = getToolSteps(message);
  const activeStep = [...steps].reverse().find((step) => step.status === "active");
  const displaySteps = steps.slice(-4);
  const pendingDetail =
    activeStep?.detail ??
    (steps.length > 0
      ? "مراجعة ما تم جمعه وتجهيز الاقتراحات"
      : "إرسال الطلب إلى Gemini وبدء البحث في Quran MCP");

  return (
    <div className="assistant-msg-enter flex w-full items-start gap-2">
      <Avatar pulse />
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-2">
          {displaySteps.length === 0 ? (
            <>
              <div className="assistant-step-enter flex items-start gap-2">
                <LoaderCircle className="mt-[3px] h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                <div className="min-w-0 flex-1 text-right">
                  <div className="text-[12px] font-medium leading-[1.6] text-[var(--ink)]">
                    تجهيز الطلب
                  </div>
                  <div className="text-[10.5px] leading-[1.6] text-[var(--muted)]">
                    {pendingDetail}
                  </div>
                </div>
              </div>
            </>
          ) : (
            displaySteps.map((step) => (
              <div
                key={step.key}
                className="assistant-step-enter flex items-start gap-2"
              >
                {step.status === "active" ? (
                  <LoaderCircle className="mt-[3px] h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                ) : step.status === "error" ? (
                  <CircleAlert className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[var(--destructive)]" />
                ) : (
                  <CircleCheck className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                )}
                <div className="min-w-0 flex-1 text-right">
                  <div
                    className={`truncate text-[12px] leading-[1.6] ${
                      step.status === "active"
                        ? "font-medium text-[var(--ink)]"
                        : step.status === "error"
                          ? "font-medium text-[var(--destructive)]"
                          : "text-[var(--muted)]"
                    }`}
                  >
                    {step.label}
                  </div>
                  <div
                    className="truncate text-[10.5px] leading-[1.6] text-[var(--muted)]"
                    title={step.detail}
                  >
                    {step.detail}
                  </div>
                </div>
              </div>
            ))
          )}

          {steps.length > 0 && !activeStep && (
            <div className="assistant-step-enter flex items-start gap-2">
              <LoaderCircle className="mt-[3px] h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
              <div className="min-w-0 flex-1 text-right">
                <div className="text-[12px] font-medium leading-[1.6] text-[var(--ink)]">
                  تحليل النتائج
                </div>
                <div className="text-[10.5px] leading-[1.6] text-[var(--muted)]">
                  {pendingDetail}
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="mt-2.5 text-right text-[10.5px] text-[var(--muted)]">
          قد يستغرق ذلك بضع ثوانٍ…
        </p>
      </div>
    </div>
  );
}

interface AssistantConversationProps {
  editor: Editor;
  chatId: string;
  initialMessages: UIMessage[];
  hasApiKey: boolean;
  historyCount: number;
  onOpenHistory: () => void;
  onClose: () => void;
  onPersist: (id: string, messages: UIMessage[]) => void;
}

function AssistantConversation({
  chatId,
  initialMessages,
  hasApiKey,
  historyCount,
  onOpenHistory,
  onClose,
  onPersist,
  editor,
}: AssistantConversationProps) {
  const { settings } = useSettings();
  const quran = useLocalQuran();
  const [input, setInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [insertedKeys, setInsertedKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [insertingKey, setInsertingKey] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const tokenRef = useRef(settings.geminiToken);
  const modelRef = useRef(settings.geminiModel);
  tokenRef.current = settings.geminiToken;
  modelRef.current = settings.geminiModel;

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: () => ({
          "x-gemini-key": tokenRef.current.trim(),
          "x-gemini-model": modelRef.current,
        }),
        prepareSendMessagesRequest: ({
          id,
          messages,
          trigger,
          messageId,
          body,
        }) => ({
          body: {
            ...body,
            id,
            messages: getRecentMessagesForRequest(messages),
            memory: buildSessionMemory(messages),
            trigger,
            messageId,
          },
        }),
      }),
    []
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    onFinish: ({ messages: finalMessages, isAbort, isError }) => {
      if (!isAbort && !isError) {
        onPersist(chatId, finalMessages);
        playSound("notify", { emphasis: "subtle" });
      }
    },
  });

  const isBusy = status === "submitted" || status === "streaming";
  const hasError = Boolean(localError || error);
  const showMissingKeyError =
    localError === "missing-key" || (!hasApiKey && Boolean(localError));
  const {
    start: startLoadingCue,
    release: releaseLoadingCue,
  } = useHold("loading", { emphasis: "subtle", volume: 0.45 });

  useEffect(() => {
    if (isBusy) startLoadingCue();
    else releaseLoadingCue();
    return () => releaseLoadingCue();
  }, [isBusy, startLoadingCue, releaseLoadingCue]);

  useEffect(() => {
    if (error) playSound("error", { emphasis: "subtle" });
  }, [error]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, status, localError]);

  useEffect(() => {
    if (hasApiKey) {
      setLocalError((current) => (current === "missing-key" ? null : current));
    }
  }, [hasApiKey]);

  const handleSend = useCallback(
    (explicitText?: string) => {
      const text = (explicitText ?? input).trim();
      if (!text || isBusy) return;
      if (!tokenRef.current.trim()) {
        playSound("error", { emphasis: "subtle" });
        setLocalError("missing-key");
        return;
      }
      setLocalError(null);
      if (explicitText === undefined) setInput("");
      void sendMessage({ text });
    },
    [input, isBusy, sendMessage]
  );

  const handleInsert = useCallback(
    async (messageId: string, surah: number, ayah: number) => {
      if (!quran.surahs || !quran.uthmani) return;
      const surahMeta = quran.surahs[String(surah)];
      const entry = quran.uthmani[`${surah}:${ayah}`];
      if (!surahMeta || !entry) {
        playSound("error", { emphasis: "subtle" });
        toast.error("تعذر العثور على هذه الآية في البيانات المحلية");
        return;
      }
      const key = `${messageId}:${surah}:${ayah}`;
      if (insertingKey) return;
      setInsertingKey(key);
      try {
        const text = ` ﴿${entry.text}﴾ [${surahMeta.name_arabic} ${ayah}] `;
        editor
          .chain()
          .focus()
          .insertContent({
            type: "text",
            text,
            marks: [
              {
                type: "verse",
                attrs: { surah: surahMeta.name_arabic, ayah },
              },
            ],
          })
          .run();
        const tr = editor.state.tr.setStoredMarks([]);
        editor.view.dispatch(tr);
        setInsertedKeys((prev) => new Set(prev).add(key));
        playSound("success", { emphasis: "subtle" });
        toast.success(
          `تم إدراج الآية ${ayah} من سورة ${surahMeta.name_arabic}`
        );
      } catch {
        playSound("error", { emphasis: "subtle" });
        toast.error("تعذر إدراج الآية");
      } finally {
        setInsertingKey(null);
      }
    },
    [editor, insertingKey, quran.surahs, quran.uthmani]
  );

  const connectionLabel = !hasApiKey
    ? "أضف مفتاح Gemini"
    : hasError
      ? "تعذر الاتصال بالمساعد"
      : "متصل بـ Quran MCP";
  const connected = hasApiKey && !hasError;

  const lastMessage = messages[messages.length - 1];
  const showPendingSearch =
    status === "submitted" && lastMessage?.role === "user";

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--ink-2)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0 text-right">
            <div className="text-[15px] font-semibold leading-tight text-[var(--ink)]">
              مساعد القرآن
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              {connected && isBusy ? (
                <LoaderCircle className="h-3 w-3 shrink-0 animate-spin text-[var(--accent)]" />
              ) : (
                <span
                  className={`h-[5px] w-[5px] shrink-0 rounded-full ${
                    connected ? "bg-[var(--accent)]" : "bg-[var(--muted)]"
                  }`}
                />
              )}
              <span className="truncate text-[11px] text-[var(--muted)]">
                {connectionLabel}
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="سجل المحادثات"
            aria-label="سجل المحادثات"
            data-ruido="open"
            data-ruido-emphasis="subtle"
            onClick={onOpenHistory}
            className="relative flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <History className="h-[15px] w-[15px]" />
            {historyCount > 0 && (
              <span className="absolute left-[3px] top-[3px] flex h-[13px] min-w-[13px] items-center justify-center rounded-full bg-[var(--ink)] px-0.5 text-[9px] font-semibold leading-none text-[var(--bg-soft)]">
                {historyCount > 9 ? "٩+" : historyCount}
              </span>
            )}
          </button>
          <button
            type="button"
            title="إغلاق المساعد"
            aria-label="إغلاق المساعد"
            data-ruido="close"
            data-ruido-emphasis="subtle"
            onClick={onClose}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {messages.length === 0 && !hasError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--surface-2)] text-[var(--ink-2)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-1 font-display text-[16.5px] font-semibold leading-snug text-[var(--ink)]">
              كيف أساعدك في الكتابة؟
            </h3>
            <p className="max-w-[262px] text-[12.5px] leading-[1.8] text-[var(--muted)]">
              اسأل عن موضوع أو آية، وسأبحث في القرآن وأقترح آيات جاهزة للإدراج
              في نصك.
            </p>
            <div className="h-2 w-full" />
            <div className="flex w-full flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  data-ruido="select"
                  data-ruido-emphasis="subtle"
                  onClick={() => handleSend(suggestion)}
                  className="flex h-[38px] w-full items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-[11px] text-right transition-colors hover:bg-[var(--surface-2)]"
                >
                  <Search className="h-[13px] w-[13px] shrink-0 text-[var(--muted)]" />
                  <span className="flex-1 text-right text-[12.5px] text-[var(--ink-2)]">
                    {suggestion}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto pe-0.5"
          >
            <div className="flex flex-col gap-3 pb-1">
              {messages.map((message, index) => {
                if (message.role === "user") {
                  const text = getUserText(message);
                  if (!text) return null;
                  return (
                    <div
                      key={message.id}
                      className="assistant-msg-enter flex w-full justify-start"
                    >
                      <div className="max-w-[270px] whitespace-pre-wrap break-words rounded-[12px] bg-[var(--surface-2)] px-[11px] py-[9px] text-right text-[13px] leading-[1.7] text-[var(--ink)]">
                        {text}
                      </div>
                    </div>
                  );
                }

                if (message.role !== "assistant") return null;

                const present = getPresentVerses(message);
                const isLast = index === messages.length - 1;
                const currentlySearching =
                  isLast && (status === "streaming" || status === "submitted");

                if (present) {
                  const messageKeyPrefix = `${message.id}:`;
                  const messageInserted = Array.from(insertedKeys).some((key) =>
                    key.startsWith(messageKeyPrefix)
                  );
                  const validVerses =
                    quran.surahs && quran.uthmani
                      ? present.verses.filter(
                          (verse) =>
                            Boolean(quran.surahs?.[String(verse.surah)]) &&
                            Boolean(
                              quran.uthmani?.[`${verse.surah}:${verse.ayah}`]
                            )
                        )
                      : present.verses;
                  const allInvalid =
                    Boolean(quran.surahs && quran.uthmani) &&
                    present.verses.length > 0 &&
                    validVerses.length === 0;
                  return (
                    <div
                      key={message.id}
                      className="assistant-msg-enter flex w-full items-start gap-2"
                    >
                      <Avatar />
                      <div className="min-w-0 flex-1">
                        <p className="whitespace-pre-line text-[13px] leading-[1.8] text-[var(--ink-2)]">
                          {present.intro}
                        </p>
                        {allInvalid ? (
                          <p className="mt-2 text-[12.5px] leading-[1.8] text-[var(--muted)]">
                            لم أتمكن من التحقق من الآيات المقترحة في البيانات
                            المحلية.
                          </p>
                        ) : present.verses.length > 0 ? (
                          <div className="mt-2 flex flex-col gap-2">
                            {validVerses.map((verse) => {
                              const key = `${message.id}:${verse.surah}:${verse.ayah}`;
                              const surahMeta =
                                quran.surahs?.[String(verse.surah)] ?? null;
                              const entry =
                                quran.uthmani?.[
                                  `${verse.surah}:${verse.ayah}`
                                ] ?? null;
                              if (!quran.surahs || !quran.uthmani) {
                                if (quran.failed) return null;
                                return (
                                  <div
                                    key={key}
                                    className="flex flex-col gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--assistant-card)] px-[11px] py-[10px]"
                                  >
                                    <div className="h-4 w-28 animate-pulse rounded bg-[var(--surface-2)]" />
                                    <div className="h-5 w-full animate-pulse rounded bg-[var(--surface-2)]" />
                                  </div>
                                );
                              }
                              if (!surahMeta || !entry) return null;
                              const inserted = insertedKeys.has(key);
                              const inserting = insertingKey === key;
                              return (
                                <div
                                  key={key}
                                  className="flex flex-col gap-1.5 rounded-[12px] border border-[var(--border)] bg-[var(--assistant-card)] px-[11px] py-[10px]"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-medium text-[var(--muted)]">
                                      {surahMeta.name_arabic} • {verse.ayah}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={inserted || inserting}
                                      onClick={() =>
                                        void handleInsert(
                                          message.id,
                                          verse.surah,
                                          verse.ayah
                                        )
                                      }
                                      className={`flex h-[26px] shrink-0 items-center gap-1 rounded-[8px] border px-[9px] text-[11px] font-medium transition-colors ${
                                        inserted
                                          ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg-soft)]"
                                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)] disabled:opacity-60"
                                      }`}
                                    >
                                      <span>
                                        {inserted
                                          ? "تم الإدراج"
                                          : inserting
                                            ? "جارٍ الإدراج…"
                                            : "إدراج"}
                                      </span>
                                      {inserted ? (
                                        <Check className="h-3 w-3" />
                                      ) : (
                                        <Plus className="h-3 w-3 text-[var(--ink-2)]" />
                                      )}
                                    </button>
                                  </div>
                                  <p
                                    dir="rtl"
                                    className="text-right text-[18.5px] leading-[1.75] text-[var(--ink)]"
                                    style={{ fontFamily: "var(--verse-font)" }}
                                  >
                                    {entry.text}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                        {messageInserted && (
                          <div className="mt-2 flex items-center justify-start gap-1.5 text-[11.5px] text-[var(--muted)]">
                            <span>تم إدراج الآية في المحرر</span>
                            <Check className="h-[13px] w-[13px] text-[var(--ink-2)]" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                if (currentlySearching) {
                  return <SearchingBubble key={message.id} message={message} />;
                }

                if (isLast) {
                  return (
                    <div
                      key={message.id}
                      className="assistant-msg-enter flex w-full items-start gap-2"
                    >
                      <Avatar />
                      <p className="flex-1 text-right text-[12.5px] leading-[1.8] text-[var(--muted)]">
                        لم أتمكن من تجهيز اقتراحات آيات لهذا الطلب. جرّب صياغة
                        الطلب بطريقة أخرى.
                      </p>
                    </div>
                  );
                }
                return null;
              })}

              {showPendingSearch && <SearchingBubble />}

              {hasError && (
                <div className="assistant-msg-enter flex w-full items-start gap-2">
                  <Avatar />
                  <div className="flex flex-1 flex-col gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--assistant-card)] px-3 py-2.5 text-right">
                    <p className="text-[12.5px] leading-[1.8] text-[var(--ink-2)]">
                      {showMissingKeyError
                        ? "أضف مفتاح Google Gemini من الإعدادات لبدء استخدام المساعد."
                        : getAssistantErrorMessage(error)}
                    </p>
                    {showMissingKeyError && (
                      <Link
                        to="/settings"
                        data-ruido=""
                        data-ruido-emphasis="subtle"
                        className="flex h-[32px] w-fit items-center gap-1.5 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
                      >
                        <Settings className="h-[13px] w-[13px]" />
                        <span>فتح الإعدادات</span>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSend();
        }}
        className="flex h-12 shrink-0 items-center gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-[9px] transition-colors focus-within:border-[var(--border-strong)]"
      >
        <input
          ref={inputRef}
          data-ruido=""
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={
            isBusy ? "يمكنك متابعة الكتابة أثناء البحث…" : "اسأل عن آية أو موضوع…"
          }
          aria-label="اكتب طلبك للمساعد"
          className="h-full min-w-0 flex-1 bg-transparent text-right text-[12.5px] text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
        />
        {isBusy ? (
          <button
            type="button"
            title="إيقاف"
            aria-label="إيقاف"
            data-ruido=""
            data-ruido-emphasis="subtle"
            onClick={() => stop()}
            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--bg-soft)] transition-transform hover:scale-[1.04] active:scale-95"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            title="إرسال"
            aria-label="إرسال"
            data-ruido=""
            data-ruido-emphasis="subtle"
            disabled={!input.trim()}
            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--bg-soft)] transition-all hover:scale-[1.04] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowUp className="h-[15px] w-[15px]" />
          </button>
        )}
      </form>
    </>
  );
}

export function AssistantPanel({ editor, onClose }: AssistantPanelProps) {
  const { settings } = useSettings();
  const chats = useLiveQuery(() => listChats(), []) ?? [];
  const [historyOpen, setHistoryOpen] = useState(false);
  const [session, setSession] = useState<ChatSession>(() => ({
    id: createChatId(),
    revision: 0,
    initialMessages: [],
  }));

  const startNewChat = useCallback(() => {
    setHistoryOpen(false);
    setSession((prev) => ({
      id: createChatId(),
      revision: prev.revision + 1,
      initialMessages: [],
    }));
  }, []);

  const openChat = useCallback((id: string, initialMessages: UIMessage[]) => {
    setHistoryOpen(false);
    setSession((prev) => ({
      id,
      revision: prev.revision + 1,
      initialMessages,
    }));
  }, []);

  const handlePersist = useCallback(
    (id: string, messages: UIMessage[]) => {
      void saveChatMessages(id, messages).catch(() => {
        // Ignore local persistence failures; the conversation stays in memory.
      });
    },
    []
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteChatRecord(id).catch(() => undefined);
      if (id === session.id) startNewChat();
    },
    [session.id, startNewChat]
  );

  return (
    <aside className="relative flex h-full w-full flex-col gap-3.5 overflow-hidden border-s border-[var(--border)] bg-[var(--surface)] px-[18px] pb-4 pt-5">
      <AssistantConversation
        key={`${session.id}:${session.revision}`}
        editor={editor}
        chatId={session.id}
        initialMessages={session.initialMessages}
        hasApiKey={Boolean(settings.geminiToken.trim())}
        historyCount={chats.length}
        onOpenHistory={() => setHistoryOpen(true)}
        onClose={onClose}
        onPersist={handlePersist}
      />

      <AnimatePresence>
        {historyOpen && (
          <motion.div
            key="assistant-history"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 z-20 flex flex-col gap-3 bg-[var(--surface)] px-[18px] pb-4 pt-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--ink-2)]">
                  <History className="h-4 w-4" />
                </div>
                <div className="text-right">
                  <div className="text-[15px] font-semibold leading-tight text-[var(--ink)]">
                    سجل المحادثات
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {chats.length > 0
                      ? `${chats.length} محادثة محفوظة على جهازك`
                      : "محفوظة على جهازك"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                title="إغلاق السجل"
                aria-label="إغلاق السجل"
                data-ruido="close"
                data-ruido-emphasis="subtle"
                onClick={() => setHistoryOpen(false)}
                className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
              >
                <X className="h-[15px] w-[15px]" />
              </button>
            </div>

            <button
              type="button"
              data-ruido="select"
              data-ruido-emphasis="subtle"
              onClick={startNewChat}
              className="flex h-[38px] w-full shrink-0 items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[13px] font-semibold text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
            >
              <Plus className="h-[15px] w-[15px]" />
              <span>محادثة جديدة</span>
            </button>

            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pe-0.5">
              {chats.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-[var(--muted)]">
                  <MessageSquare className="h-6 w-6 opacity-60" />
                  <p className="text-[12px]">لا توجد محادثات محفوظة بعد.</p>
                </div>
              ) : (
                chats.map((chat) => {
                  const active = chat.id === session.id;
                  return (
                    <div
                      key={chat.id}
                      className={`group flex items-center gap-1 rounded-[10px] border px-2 py-2 transition-colors ${
                        active
                          ? "border-[var(--border)] bg-[var(--surface-2)]"
                          : "border-transparent hover:bg-[var(--surface-2)]"
                      }`}
                    >
                      <button
                        type="button"
                        data-ruido="select"
                        data-ruido-emphasis="subtle"
                        onClick={() => openChat(chat.id, chat.messages)}
                        className="flex min-w-0 flex-1 flex-col gap-0.5 text-right"
                      >
                        <span className="truncate text-[12.5px] font-medium text-[var(--ink)]">
                          {chat.title}
                        </span>
                        <span className="text-[10.5px] text-[var(--muted)]">
                          {formatRelativeTime(chat.updatedAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        title="حذف المحادثة"
                        aria-label="حذف المحادثة"
                        data-ruido="close"
                        data-ruido-emphasis="subtle"
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleDelete(chat.id);
                        }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] opacity-70 transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)] group-hover:opacity-100"
                      >
                        <Trash2 className="h-[13px] w-[13px]" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
