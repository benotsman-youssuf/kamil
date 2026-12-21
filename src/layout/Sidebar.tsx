import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useParams } from "react-router-dom";
import { useEditor } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ChevronLeft, Files, Menu, PanelRight, Sparkles, X } from "lucide-react";
import { Toaster, toast } from "sonner";
import { AppSidebar } from "@/components/app-sidebar";
import { AssistantPanel } from "@/components/assistant/AssistantPanel";
import { PublishDialog } from "@/components/publish/PublishDialog";
import { EditorLayout } from "@/components/editor/EditorLayout";
import { ExportDropdown } from "@/components/editor/ExportDropdown";
import { SaveStatus, type SaveState } from "@/components/SaveStatus";
import {
  VerseSidebar,
  type SelectedVerse,
} from "@/components/verse/VerseSidebar";
import { editorExtensions } from "@/constants/editor";
import { setActiveVerseKey } from "@/components/editor/verse-mark";
import { EMPTY_DOC, parseStoredContent } from "@/lib/content-migration";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sound";

const MIN_ASSISTANT_WIDTH = 300;
const MAX_ASSISTANT_WIDTH = 620;
const DEFAULT_ASSISTANT_WIDTH = 360;

const MOBILE_FAB_ITEM_CLASS =
  "h-11 min-w-[128px] gap-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-4 text-[13px] font-semibold text-[var(--ink)] shadow-[0_8px_20px_rgba(24,25,22,0.10)] transition-transform active:scale-[0.98]";

const MOBILE_ACTIONS_VARIANTS: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.035 },
  },
  exit: {
    transition: { staggerChildren: 0.02, staggerDirection: -1 },
  },
};

const MOBILE_ACTION_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.97 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
  },
  exit: {
    opacity: 0,
    y: 6,
    scale: 0.97,
    transition: { duration: 0.1 },
  },
};

function getMaxAssistantWidth(): number {
  if (typeof window === "undefined") return MAX_ASSISTANT_WIDTH;
  return Math.max(
    MIN_ASSISTANT_WIDTH,
    Math.min(MAX_ASSISTANT_WIDTH, window.innerWidth - 400)
  );
}

function clampAssistantWidth(width: number): number {
  const numeric = Number.isFinite(width) ? width : DEFAULT_ASSISTANT_WIDTH;
  return Math.min(Math.max(numeric, MIN_ASSISTANT_WIDTH), getMaxAssistantWidth());
}

function isTextEntryElement(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable) return true;
  return (
    element.tagName === "INPUT" ||
    element.tagName === "TEXTAREA" ||
    element.tagName === "SELECT"
  );
}

export default function SideBar() {
  const { id } = useParams();
  const { settings, updateSettings, resolvedTheme } = useSettings();
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1280px)").matches
  );
  const [sidebarOpen, setSidebarOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1280px)").matches
  );
  const [pageTitle, setPageTitle] = useState("");
  const [status, setStatus] = useState<SaveState>("saved");
  const [selectedVerse, setSelectedVerse] = useState<SelectedVerse | null>(
    null
  );
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [assistantWidth, setAssistantWidth] = useState(() =>
    clampAssistantWidth(settings.assistantWidth)
  );
  const [isResizingAssistant, setIsResizingAssistant] = useState(false);
  const assistantWidthRef = useRef(assistantWidth);
  assistantWidthRef.current = assistantWidth;
  const resizeSessionRef = useRef<{
    startX: number;
    startWidth: number;
  } | null>(null);

  const idRef = useRef(id);
  idRef.current = id;
  const saveTimerRef = useRef<number | null>(null);
  const pendingRef = useRef<{ pageId: number; content: JSONContent } | null>(
    null
  );

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const handler = () => {
      setIsDesktop(media.matches);
      setSidebarOpen(media.matches);
    };
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    setAssistantWidth((prev) => clampAssistantWidth(prev));
  }, [isDesktop]);

  useEffect(() => {
    return () => {
      if (resizeSessionRef.current) {
        resizeSessionRef.current = null;
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
      }
    };
  }, []);

  const saveContent = useCallback(
    async (pageId: number, content: JSONContent) => {
      try {
        setStatus("saving");
        await db.pages.update(pageId, {
          content: JSON.stringify(content),
          updatedAt: new Date().toISOString(),
        });
        setStatus("saved");
      } catch (error) {
        console.error("Error saving page:", error);
        playSound("error", { emphasis: "subtle" });
        setStatus("error");
        toast.error("فشل الحفظ");
        window.setTimeout(() => setStatus("saved"), 2500);
      }
    },
    []
  );

  const scheduleSave = useCallback(
    (pageId: number, content: JSONContent) => {
      pendingRef.current = { pageId, content };
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) {
          void saveContent(pending.pageId, pending.content);
        }
      }, 750);
    },
    [saveContent]
  );

  useEffect(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending) {
      void saveContent(pending.pageId, pending.content);
    }
  }, [id, saveContent]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) {
        void saveContent(pending.pageId, pending.content);
      }
    };
  }, [saveContent]);

  const editor = useEditor(
    {
      extensions: editorExtensions,
      content: EMPTY_DOC,
      immediatelyRender: true,
      editorProps: {
        attributes: {
          class: "tiptap",
          dir: "rtl",
          "data-ruido": "",
        },
      },
      onUpdate: ({ editor: currentEditor }) => {
        const json = currentEditor.getJSON();
        const currentId = idRef.current;
        if (currentId) {
          scheduleSave(Number(currentId), json);
        }
      },
    },
    []
  );

  useEffect(() => {
    if (!editor || !id) return;
    let cancelled = false;
    setSelectedVerse(null);

    const loadPage = async () => {
      try {
        const page = await db.pages.get(Number(id));
        if (cancelled) return;
        if (!page) {
          setPageTitle("");
          editor.commands.setContent(EMPTY_DOC, { emitUpdate: false });
          return;
        }
        const doc = parseStoredContent(page.content);
        editor.commands.setContent(doc, { emitUpdate: false });
        setPageTitle(page.name);
        setStatus("saved");
      } catch (error) {
        console.error("Error fetching page:", error);
        if (!cancelled) {
          playSound("error", { emphasis: "subtle" });
          toast.error("تعذر تحميل الصفحة");
        }
      }
    };

    void loadPage();
    return () => {
      cancelled = true;
    };
  }, [id, editor]);

  useEffect(() => {
    if (!editor) return;
    const key = selectedVerse
      ? `${selectedVerse.surahName}|${selectedVerse.ayah}`
      : null;
    setActiveVerseKey(editor, key);
  }, [editor, selectedVerse]);

  useEffect(() => {
    if (!settings.assistantEnabled) setAssistantOpen(false);
  }, [settings.assistantEnabled]);

  useEffect(() => {
    if (!isDesktop) setSidebarOpen(false);
  }, [id, isDesktop]);

  useEffect(() => {
    if (
      isDesktop ||
      sidebarOpen ||
      assistantOpen ||
      selectedVerse ||
      id ||
      keyboardOpen
    ) {
      setMobileActionsOpen(false);
    }
  }, [
    isDesktop,
    sidebarOpen,
    assistantOpen,
    selectedVerse,
    id,
    keyboardOpen,
  ]);

  useEffect(() => {
    const viewport = window.visualViewport;
    let baselineHeight = Math.max(
      window.innerHeight,
      viewport?.height ?? window.innerHeight
    );
    let frame = 0;
    let timer = 0;

    const update = () => {
      const height = Math.min(
        window.innerHeight,
        viewport?.height ?? window.innerHeight
      );
      if (!isTextEntryElement(document.activeElement)) {
        baselineHeight = height;
        setKeyboardOpen(false);
        return;
      }
      const shrunk = height < baselineHeight - 120;
      if (!shrunk) baselineHeight = Math.max(baselineHeight, height);
      setKeyboardOpen(shrunk);
    };

    const handleFocusIn = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(update);
    };
    const handleFocusOut = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 0);
    };
    const handleResize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(update);
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    viewport?.addEventListener("resize", handleResize);
    window.addEventListener("resize", handleResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      viewport?.removeEventListener("resize", handleResize);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    if ((!sidebarOpen && !mobileActionsOpen) || isDesktop) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        setMobileActionsOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [sidebarOpen, mobileActionsOpen, isDesktop]);

  useEffect(() => {
    if (!selectedVerse) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedVerse(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedVerse]);

  const handleContentClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const verseEl = target.closest<HTMLElement>("[data-verse-surah]");
    if (!verseEl || !verseEl.closest(".tiptap")) return;
    const surahName = verseEl.getAttribute("data-verse-surah");
    const ayah = Number(verseEl.getAttribute("data-verse-ayah"));
    if (surahName && Number.isFinite(ayah) && ayah > 0) {
      setAssistantOpen(false);
      setSelectedVerse({ surahName, ayah });
    }
  };

  const applyAssistantWidth = useCallback(
    (width: number, commit = false) => {
      const clamped = clampAssistantWidth(width);
      assistantWidthRef.current = clamped;
      setAssistantWidth(clamped);
      if (commit) {
        updateSettings({ assistantWidth: clamped });
      }
    },
    [updateSettings]
  );

  const handleAssistantResizeStart = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!isDesktop) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      resizeSessionRef.current = {
        startX: event.clientX,
        startWidth: assistantWidthRef.current,
      };
      setIsResizingAssistant(true);
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";
    },
    [isDesktop]
  );

  const handleAssistantResizeMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = resizeSessionRef.current;
      if (!session) return;
      const delta = event.clientX - session.startX;
      applyAssistantWidth(session.startWidth + delta);
    },
    [applyAssistantWidth]
  );

  const handleAssistantResizeEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!resizeSessionRef.current) return;
      resizeSessionRef.current = null;
      setIsResizingAssistant(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture may already be released.
      }
      updateSettings({ assistantWidth: assistantWidthRef.current });
    },
    [updateSettings]
  );

  const handleAssistantResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 16 : -16;
      applyAssistantWidth(assistantWidthRef.current + step, true);
    },
    [applyAssistantWidth]
  );

  return (
    <div
      dir="rtl"
      className="flex h-dvh w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]"
    >
      <AnimatePresence>
        {sidebarOpen && !isDesktop && (
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] xl:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.div
            key="app-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 300, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={`h-full shrink-0 overflow-hidden ${
              isDesktop
                ? "relative z-10"
                : "fixed inset-y-0 right-0 z-40 max-w-[85vw]"
            }`}
          >
            <AppSidebar
              onCollapse={() => setSidebarOpen(false)}
              onNavigate={() => {
                if (!isDesktop) setSidebarOpen(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex min-w-0 flex-1 flex-col bg-[var(--bg-soft)]">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:h-16 sm:gap-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-2 text-[12px] sm:gap-2.5 sm:text-[12.5px]">
            {!sidebarOpen && (
              <button
                type="button"
                title="إظهار الشريط الجانبي"
                aria-label="إظهار الشريط الجانبي"
                data-ruido="open"
                data-ruido-emphasis="subtle"
                onClick={() => setSidebarOpen(true)}
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)] sm:h-[30px] sm:w-[30px]"
              >
                <PanelRight className="h-[17px] w-[17px]" />
              </button>
            )}
            <Files className="hidden h-[15px] w-[15px] shrink-0 text-[var(--muted)] sm:block" />
            <span className="hidden text-[var(--muted)] sm:inline">الصفحات</span>
            <ChevronLeft className="hidden h-3.5 w-3.5 shrink-0 text-[var(--muted)] sm:block" />
            <span className="truncate font-medium text-[var(--ink-2)]">
              {pageTitle || "صفحة"}
            </span>
            <div className="ms-auto sm:hidden">
              <SaveStatus state={status} />
            </div>
          </div>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <SaveStatus state={status} />
            {settings.assistantEnabled && (
              <button
                type="button"
                title="مساعد القرآن"
                aria-label="مساعد القرآن"
                data-ruido={assistantOpen ? "close" : "open"}
                data-ruido-emphasis="subtle"
                aria-pressed={assistantOpen}
                onClick={() => {
                  setAssistantOpen((open) => {
                    const next = !open;
                    if (next) setSelectedVerse(null);
                    return next;
                  });
                }}
                className={`flex h-[34px] items-center gap-1.5 rounded-[10px] border px-2 text-[13px] font-semibold transition-colors sm:gap-2 sm:px-3 ${
                  assistantOpen
                    ? "border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] hover:bg-[var(--surface-2)]"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span className="hidden sm:inline">المساعد</span>
              </button>
            )}
            <PublishDialog editor={editor} pageTitle={pageTitle} pageId={Number(id)} />
            <ExportDropdown editor={editor} />
          </div>
        </header>

        <div
          className="min-h-0 flex-1 overflow-y-auto"
          onClick={handleContentClick}
        >
          <div className="page-enter mx-auto flex w-full max-w-[780px] flex-col items-center gap-4 px-4 pb-16 pt-3 sm:gap-[18px] sm:px-7 sm:pb-20">
            <EditorLayout editor={editor} />
          </div>
        </div>
      </main>

      <AnimatePresence>
        {assistantOpen && !isDesktop && (
          <motion.div
            key="assistant-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] xl:hidden"
            onClick={() => setAssistantOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {assistantOpen && settings.assistantEnabled && (
          <motion.div
            key="assistant-panel"
            initial={{ width: 0, opacity: 0 }}
            animate={{
              width: isDesktop ? assistantWidth : DEFAULT_ASSISTANT_WIDTH,
              opacity: 1,
            }}
            exit={{ width: 0, opacity: 0 }}
            transition={
              isResizingAssistant
                ? { duration: 0 }
                : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
            }
            className={`h-full shrink-0 overflow-hidden ${
              isDesktop
                ? "relative z-10"
                : "fixed inset-y-0 left-0 z-40 max-w-[92vw]"
            }`}
          >
            <AssistantPanel
              editor={editor}
              onClose={() => setAssistantOpen(false)}
            />
            {isDesktop && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="تغيير عرض لوحة المساعد"
                aria-valuemin={MIN_ASSISTANT_WIDTH}
                aria-valuemax={MAX_ASSISTANT_WIDTH}
                aria-valuenow={Math.round(assistantWidth)}
                tabIndex={0}
                title="اسحب لتغيير عرض اللوحة"
                onPointerDown={handleAssistantResizeStart}
                onPointerMove={handleAssistantResizeMove}
                onPointerUp={handleAssistantResizeEnd}
                onPointerCancel={handleAssistantResizeEnd}
                onLostPointerCapture={handleAssistantResizeEnd}
                onKeyDown={handleAssistantResizeKeyDown}
                className={`group absolute inset-y-0 right-0 z-30 w-2 cursor-col-resize touch-none outline-none ${
                  isResizingAssistant ? "bg-[var(--accent)]/10" : ""
                }`}
              >
                <span
                  className={`absolute inset-y-0 right-0 w-[3px] transition-colors duration-150 ${
                    isResizingAssistant
                      ? "bg-[var(--accent)]"
                      : "bg-transparent group-hover:bg-[var(--border-strong)] group-focus-visible:bg-[var(--accent)]"
                  }`}
                />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedVerse && !isDesktop && (
          <motion.div
            key="verse-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] xl:hidden"
            onClick={() => setSelectedVerse(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {selectedVerse && (
          <motion.div
            key="verse-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 360, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={`h-full shrink-0 overflow-hidden ${
              isDesktop
                ? "relative z-10"
                : "fixed inset-y-0 left-0 z-40 max-w-[92vw]"
            }`}
          >
            <VerseSidebar
              verse={selectedVerse}
              onClose={() => setSelectedVerse(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {!isDesktop &&
        !sidebarOpen &&
        !assistantOpen &&
        !selectedVerse &&
        !keyboardOpen && (
        <div className="sm:hidden">
          <AnimatePresence>
            {mobileActionsOpen && (
              <motion.button
                key="mobile-actions-backdrop"
                type="button"
                aria-label="إغلاق إجراءات المحرر"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setMobileActionsOpen(false)}
                className="fixed inset-0 z-30 cursor-default bg-transparent"
              />
            )}
          </AnimatePresence>

          <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-40 flex flex-col items-end gap-2.5">
            <AnimatePresence>
              {mobileActionsOpen && (
                <motion.div
                  key="mobile-actions"
                  variants={MOBILE_ACTIONS_VARIANTS}
                  initial="hidden"
                  animate="show"
                  exit="exit"
                  className="flex flex-col items-end gap-2.5"
                >
                  {settings.assistantEnabled && (
                    <motion.div variants={MOBILE_ACTION_ITEM_VARIANTS}>
                      <button
                        type="button"
                        data-ruido="open"
                        data-ruido-emphasis="subtle"
                        onClick={() => {
                          setMobileActionsOpen(false);
                          setSelectedVerse(null);
                          setAssistantOpen(true);
                        }}
                        className={`flex items-center justify-center ${MOBILE_FAB_ITEM_CLASS}`}
                      >
                        <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                        <span>المساعد</span>
                      </button>
                    </motion.div>
                  )}
                  <motion.div variants={MOBILE_ACTION_ITEM_VARIANTS}>
                    <PublishDialog
                      editor={editor}
                      pageTitle={pageTitle}
                      pageId={Number(id)}
                      triggerClassName={MOBILE_FAB_ITEM_CLASS}
                      onOpenChange={(open) => {
                        if (!open) setMobileActionsOpen(false);
                      }}
                    />
                  </motion.div>
                  <motion.div variants={MOBILE_ACTION_ITEM_VARIANTS}>
                    <ExportDropdown
                      editor={editor}
                      triggerClassName={MOBILE_FAB_ITEM_CLASS}
                      menuSide="top"
                      onAction={() => setMobileActionsOpen(false)}
                    />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              title="إجراءات المحرر"
              aria-label="إجراءات المحرر"
              data-ruido={mobileActionsOpen ? "close" : "open"}
              data-ruido-emphasis="subtle"
              aria-expanded={mobileActionsOpen}
              onClick={() => setMobileActionsOpen((open) => !open)}
              whileTap={{ scale: 0.93 }}
              className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] shadow-[0_8px_22px_rgba(24,25,22,0.14)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mobileActionsOpen ? "close" : "menu"}
                  initial={{ opacity: 0, rotate: -30, scale: 0.85 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 30, scale: 0.85 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="flex items-center justify-center"
                >
                  {mobileActionsOpen ? (
                    <X className="h-5 w-5" />
                  ) : (
                    <Menu className="h-5 w-5" />
                  )}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      )}

      <Toaster
        position="top-center"
        theme={resolvedTheme}
        toastOptions={{
          style: {
            background: "var(--surface)",
            color: "var(--ink)",
            border: "1px solid var(--border)",
          },
        }}
      />
    </div>
  );
}
