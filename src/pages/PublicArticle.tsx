import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import { Check, Copy, LoaderCircle } from "lucide-react";
import { publicArticleExtensions } from "@/constants/editor";
import {
  extractArticleText,
  extractHeadings,
  type ArticleHeading,
  type PublishableDoc,
} from "@/lib/publish";

interface PublicArticleData {
  name: string;
  slug: string;
  title: string;
  content: PublishableDoc;
  publishedAt: string;
}

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function readingTime(content: PublishableDoc): string {
  const text = extractArticleText(content);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 180));
  return minutes === 1 ? "دقيقة قراءة" : `${minutes} دقائق قراءة`;
}

function ArticleBody({ content }: { content: PublishableDoc }) {
  const editor = useEditor({
    extensions: publicArticleExtensions,
    editable: false,
    content,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: "tiptap public-article-body",
        dir: "rtl",
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const headings =
      editor.view.dom.querySelectorAll<HTMLElement>("h2, h3");
    headings.forEach((heading, index) => {
      heading.id = `article-section-${index}`;
    });
  }, [editor]);

  return <EditorContent editor={editor} />;
}

function TocList({
  headings,
  activeIndex,
  onSelect,
}: {
  headings: ArticleHeading[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  return (
    <nav className="mt-3 flex flex-col items-start gap-1">
      {headings.map((heading, index) => (
        <button
          key={`${heading.text}-${index}`}
          type="button"
          data-ruido="select"
          data-ruido-emphasis="subtle"
          onClick={() => onSelect(index)}
          className={`block w-full text-right text-[12.5px] leading-[1.75] transition-colors ${
            heading.level === 3 ? "pr-3" : ""
          } ${
            activeIndex === index
              ? "font-semibold text-[var(--accent)]"
              : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          {heading.text}
        </button>
      ))}
    </nav>
  );
}

export default function PublicArticle() {
  const params = useParams<{ name: string; slug: string }>();
  const name = decodeSegment(params.name ?? "");
  const slug = decodeSegment(params.slug ?? "");
  const [article, setArticle] = useState<PublicArticleData | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [activeHeading, setActiveHeading] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setArticle(null);
    setActiveHeading(0);
    setCopied(false);

    fetch(
      `/api/published/${encodeURIComponent(name)}/${encodeURIComponent(slug)}`
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("not_found");
        const data = (await response.json()) as PublicArticleData;
        if (!data || typeof data.title !== "string" || !data.content) {
          throw new Error("invalid");
        }
        if (!cancelled) {
          setArticle(data);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [name, slug]);

  const headings = useMemo(
    () => (article ? extractHeadings(article.content) : []),
    [article]
  );

  const goToHeading = (index: number) => {
    setActiveHeading(index);
    document
      .getElementById(`article-section-${index}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard failures
    }
  };

  if (status === "loading") {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center gap-2 bg-[var(--bg)] text-[var(--muted)]"
      >
        <LoaderCircle className="h-4 w-4 animate-spin" />
        <span className="text-xs">جارٍ تحميل المقال…</span>
      </div>
    );
  }

  if (status === "error" || !article) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[var(--bg)] px-6 text-center text-[var(--ink)]"
      >
        <h1 className="font-display text-2xl font-bold">المقال غير موجود</h1>
        <p className="text-sm leading-[1.8] text-[var(--muted)]">
          تأكد من الرابط أو عد إلى الصفحة الرئيسية.
        </p>
        <Link
          to="/"
          data-ruido=""
          className="mt-4 flex h-10 items-center rounded-lg bg-[var(--ink)] px-5 text-sm font-semibold text-[var(--bg-soft)] transition-opacity hover:opacity-90"
        >
          العودة إلى كمّل
        </Link>
      </div>
    );
  }

  const publishedDate = formatDate(article.publishedAt);

  return (
    <div
      dir="rtl"
      className="min-h-screen overflow-x-hidden bg-[var(--bg)] text-[var(--ink)]"
    >
      <header className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-14">
        <Link
          to="/"
          data-ruido=""
          data-ruido-emphasis="subtle"
          className="flex items-center gap-2.5"
          aria-label="كمّل"
        >
          <img
            src="/logo.png"
            alt=""
            className="h-6 w-6 rounded-[6px] object-cover"
            draggable={false}
          />
          <span className="font-display text-[17px] font-bold leading-none text-[var(--ink)]">
            دفتر {article.name}
          </span>
        </Link>

        <button
          type="button"
          title={copied ? "تم النسخ" : "نسخ الرابط"}
          aria-label={copied ? "تم النسخ" : "نسخ الرابط"}
          data-ruido="success"
          data-ruido-emphasis="subtle"
          onClick={() => void copyLink()}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
        >
          {copied ? (
            <Check className="h-[13px] w-[13px]" />
          ) : (
            <Copy className="h-[13px] w-[13px]" />
          )}
          <span>{copied ? "تم النسخ" : "نسخ الرابط"}</span>
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-[1328px] items-start justify-center gap-8 px-5 pb-16 pt-5 sm:px-8 lg:gap-[76px] lg:px-14">
        {headings.length > 0 && (
          <aside className="sticky top-8 hidden w-[176px] shrink-0 lg:block">
            <div className="text-right text-[11.5px] font-semibold text-[var(--muted)]">
              المحتويات
            </div>
            <TocList
              headings={headings}
              activeIndex={activeHeading}
              onSelect={goToHeading}
            />
          </aside>
        )}

        <article className="min-w-0 w-full max-w-[720px]">
          <h1 className="font-display text-[28px] font-bold leading-[1.38] text-[var(--ink)] sm:text-[36px]">
            {article.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] leading-[1.6] text-[var(--muted)]">
            <span>{article.name}</span>
            <span>·</span>
            <span>{publishedDate}</span>
            <span>·</span>
            <span>{readingTime(article.content)}</span>
          </div>

          <div className="mt-5 h-px w-full bg-[var(--border)]" />

          {headings.length > 0 && (
            <nav className="mt-5 border-b border-[var(--border)] pb-4 lg:hidden">
              <div className="text-right text-[11.5px] font-semibold text-[var(--muted)]">
                المحتويات
              </div>
              <TocList
                headings={headings}
                activeIndex={activeHeading}
                onSelect={goToHeading}
              />
            </nav>
          )}

          <div className="mt-6">
            <ArticleBody content={article.content} />
          </div>

          <div className="mt-9 flex items-center justify-between border-t border-[var(--border)] pt-4 text-[11px] text-[var(--muted)]">
            <span>آخر تحديث: {publishedDate}</span>
            <span className="font-medium text-[var(--accent)]">
              منشور عبر كمّل
            </span>
          </div>
        </article>
      </main>
    </div>
  );
}
