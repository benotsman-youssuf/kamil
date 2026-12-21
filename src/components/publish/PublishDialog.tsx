import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import {
  Check,
  Copy,
  Globe,
  LoaderCircle,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import {
  buildPublicPath,
  normalizeAccountName,
  prepareArticleForPublish,
  slugifyName,
  slugifyTitle,
  type PublishableDoc,
} from "@/lib/publish";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sound";

interface PublishDialogProps {
  editor: Editor;
  pageTitle: string;
  pageId?: number;
  triggerClassName?: string;
  onOpenChange?: (open: boolean) => void;
}

const DEFAULT_TRIGGER_CLASS =
  "h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px] font-semibold text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] sm:gap-2 sm:px-3";

interface PreparedArticle {
  title: string;
  content: PublishableDoc;
  slug: string;
}

interface PublishedInfo {
  title: string;
  path: string;
  url: string;
}

function readableUrl(url: string): string {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
}

export function PublishDialog({
  editor,
  pageTitle,
  pageId,
  triggerClassName = DEFAULT_TRIGGER_CLASS,
  onOpenChange,
}: PublishDialogProps) {
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [prepared, setPrepared] = useState<PreparedArticle | null>(null);
  const [published, setPublished] = useState<PublishedInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const showCopied = useCallback(() => {
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1600);
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
    if (nextOpen) {
      setPublished(null);
      setError(null);
      setCopied(false);
      const doc = editor.getJSON();
      const fallback = pageTitle.trim() || "مقال";
      const result = prepareArticleForPublish(doc, fallback);
      if (result) {
        setPrepared({
          title: result.title,
          content: result.content,
          slug: slugifyTitle(result.title),
        });
      } else {
        setPrepared(null);
      }
    }
  };

  const accountName = normalizeAccountName(settings.accountName);
  const publishedAccountName = slugifyName(accountName);
  const previewPath = prepared
    ? buildPublicPath(publishedAccountName, prepared.slug)
    : "";
  const previewUrl =
    typeof window !== "undefined" && previewPath
      ? `${window.location.origin}${previewPath}`
      : previewPath;

  const copyLink = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      playSound("success", { emphasis: "subtle" });
      showCopied();
    } catch {
      playSound("error", { emphasis: "subtle" });
      setError("تعذر نسخ الرابط.");
    }
  };

  const handlePublish = async () => {
    if (!prepared || loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: publishedAccountName,
          title: prepared.title,
          content: prepared.content,
        }),
      });
      let payload: {
        error?: string;
        path?: string;
        title?: string;
        name?: string;
        slug?: string;
        publishedAt?: string;
      } = {};
      try {
        payload = (await response.json()) as typeof payload;
      } catch {
        payload = {};
      }
      if (!response.ok || !payload.path) {
        throw new Error(payload.error ?? "publish_failed");
      }
      const publishedTitle = payload.title ?? prepared.title;
      setPublished({
        title: publishedTitle,
        path: payload.path,
        url: `${window.location.origin}${payload.path}`,
      });
      if (
        typeof pageId === "number" &&
        Number.isFinite(pageId) &&
        pageId > 0
      ) {
        await db.pages.update(pageId, {
          publishedName: payload.name ?? publishedAccountName,
          publishedSlug: payload.slug ?? prepared.slug,
          publishedTitle,
          publishedPath: payload.path,
          publishedAt: payload.publishedAt ?? new Date().toISOString(),
        });
      }
      playSound("success", { emphasis: "strong" });
    } catch {
      playSound("error");
      setError("تعذر نشر المقال. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          title="نشر المقال"
          data-ruido="open"
          data-ruido-emphasis="subtle"
          className={`flex cursor-pointer items-center justify-center ${triggerClassName}`}
        >
          <Globe className="h-4 w-4" />
          <span>نشر</span>
        </button>
      </DialogTrigger>

      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%-2rem)] gap-0 overflow-hidden rounded-[18px] border-[var(--border)] bg-[var(--surface)] p-0 shadow-[0_24px_70px_rgba(24,25,22,0.18)] sm:max-w-[500px]"
      >
        {published ? (
          <div className="relative p-6 text-center">
            <DialogDescription className="sr-only">
              المقال متاح الآن للقراءة على الرابط العام.
            </DialogDescription>
            <DialogClose asChild>
              <button
                type="button"
                title="إغلاق"
                aria-label="إغلاق"
                data-ruido="close"
                data-ruido-emphasis="subtle"
                className="absolute left-4 top-4 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
              >
                <X className="h-[15px] w-[15px]" />
              </button>
            </DialogClose>

            <div className="mx-auto flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
              <Check className="h-[21px] w-[21px]" />
            </div>
            <DialogTitle className="mt-3 text-[18px] font-semibold text-[var(--ink)]">
              تم نشر المقال
            </DialogTitle>
            <p className="mt-1 text-xs leading-[1.65] text-[var(--muted)]">
              مقالك متاح الآن للقراءة على الرابط:
            </p>

            <div className="mt-4 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
              <button
                type="button"
                title={copied ? "تم النسخ" : "نسخ الرابط"}
                aria-label={copied ? "تم النسخ" : "نسخ الرابط"}
                onClick={() => void copyLink(published.url)}
                className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
              >
                {copied ? (
                  <Check className="h-[14px] w-[14px]" />
                ) : (
                  <Copy className="h-[14px] w-[14px]" />
                )}
              </button>
              <span
                dir="ltr"
                title={published.url}
                className="min-w-0 flex-1 break-all text-left text-[11.5px] leading-[1.5] text-[var(--ink-2)]"
              >
                {readableUrl(published.url)}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <a
                href={published.path}
                target="_blank"
                rel="noopener noreferrer"
                data-ruido=""
                data-ruido-emphasis="subtle"
                className="flex h-[38px] items-center justify-center rounded-[10px] bg-[var(--ink)] px-4 text-[12.5px] font-semibold text-[var(--bg-soft)] transition-opacity hover:opacity-90"
              >
                فتح الصفحة العامة
              </a>
              <Button
                type="button"
                variant="outline"
                sound={false}
                onClick={() => void copyLink(published.url)}
                className="h-[38px] rounded-[10px] border-[var(--border)] bg-[var(--surface)] px-3.5 text-[12.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)]"
              >
                نسخ الرابط
              </Button>
            </div>
            <p className="mt-3 text-[10.5px] leading-[1.6] text-[var(--muted)]">
              يمكن لأي شخص لديه الرابط قراءة المقال.
            </p>
          </div>
        ) : (
          <div className="p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 text-right">
                <DialogTitle className="text-[17px] font-semibold leading-snug text-[var(--ink)]">
                  نشر المقال
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs leading-[1.55] text-[var(--muted)]">
                  سيظهر المقال للقراءة العامة على رابط عام.
                </DialogDescription>
              </div>
              <DialogClose asChild>
                <button
                  type="button"
                  title="إغلاق"
                  aria-label="إغلاق"
                  data-ruido="close"
                  data-ruido-emphasis="subtle"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                >
                  <X className="h-[15px] w-[15px]" />
                </button>
              </DialogClose>
            </div>

            <div className="mt-5">
              <div className="text-right text-[10.5px] font-medium text-[var(--muted)]">
                الرابط العام
              </div>
              <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
                <button
                  type="button"
                  title={copied ? "تم النسخ" : "نسخ الرابط"}
                  aria-label={copied ? "تم النسخ" : "نسخ الرابط"}
                  onClick={() => void copyLink(previewUrl)}
                  className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
                >
                  {copied ? (
                    <Check className="h-[14px] w-[14px]" />
                  ) : (
                    <Copy className="h-[14px] w-[14px]" />
                  )}
                </button>
                <div className="min-w-0 flex-1 text-right">
                  <div className="truncate text-[13px] font-semibold text-[var(--ink)]">
                    {prepared?.title || "مقال"}
                  </div>
                  <div
                    dir="ltr"
                    title={previewUrl}
                    className="mt-0.5 break-all text-left text-[10.5px] leading-[1.45] text-[var(--muted)]"
                  >
                    {previewUrl ? readableUrl(previewUrl) : "—"}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-right text-[11px] leading-[1.6] text-[var(--muted)]">
                المقال عام افتراضيًا، ويمكن لأي شخص لديه الرابط قراءته.
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-3 text-right text-[11.5px] text-[var(--destructive)]"
              >
                {error}
              </p>
            )}

            <div className="mt-5 flex items-center gap-2 border-t border-[var(--border)] pt-4">
              <button
                type="button"
                onClick={() => void handlePublish()}
                disabled={loading || !prepared}
                className="flex h-[38px] items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-4 text-[12.5px] font-semibold text-[var(--bg-soft)] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {loading && (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>{loading ? "جارٍ النشر…" : "نشر المقال"}</span>
              </button>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  sound={false}
                  data-ruido="close"
                  data-ruido-emphasis="subtle"
                  className="h-[38px] rounded-[10px] px-3 text-[12.5px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)]"
                >
                  إلغاء
                </Button>
              </DialogClose>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
