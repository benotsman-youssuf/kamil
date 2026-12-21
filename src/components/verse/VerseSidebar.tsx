import { useEffect, useState } from "react";
import { BookOpen, Check, ChevronDown, Copy, X } from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound";
import {
  getTafsirForVerse,
  loadSurahs,
  loadUthmani,
  type SurahMeta,
} from "@/lib/quran-data";

export interface SelectedVerse {
  surahName: string;
  ayah: number;
}

interface VerseSidebarProps {
  verse: SelectedVerse;
  onClose: () => void;
}

export function VerseSidebar({ verse, onClose }: VerseSidebarProps) {
  const [meta, setMeta] = useState<SurahMeta | null>(null);
  const [verseText, setVerseText] = useState<string | null>(null);
  const [tafsirText, setTafsirText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMeta(null);
    setVerseText(null);
    setTafsirText(null);
    setExpanded(false);
    setCopied(false);

    const load = async () => {
      try {
        const [surahs, uthmani] = await Promise.all([
          loadSurahs(),
          loadUthmani(),
        ]);
        const surahMeta =
          Object.values(surahs).find(
            (surah) => surah.name_arabic === verse.surahName
          ) ?? null;
        if (!surahMeta) {
          throw new Error("Surah not found");
        }
        const key = `${surahMeta.id}:${verse.ayah}`;
        const entry = uthmani[key];
        if (!entry) {
          throw new Error("Verse not found");
        }
        if (cancelled) return;
        setMeta(surahMeta);
        setVerseText(entry.text);
        setLoading(false);
        setTafsirLoading(true);
        try {
          const tafsir = await getTafsirForVerse(key);
          if (!cancelled) setTafsirText(tafsir);
        } catch {
          if (!cancelled) setTafsirText(null);
        } finally {
          if (!cancelled) setTafsirLoading(false);
        }
      } catch {
        if (cancelled) return;
        setError("تعذر تحميل بيانات هذه الآية.");
        setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [verse.surahName, verse.ayah]);

  const handleCopy = async () => {
    if (!verseText || !meta) return;
    try {
      await navigator.clipboard.writeText(
        `﴿ ${verseText} ﴾ [سورة ${meta.name_arabic} • الآية ${verse.ayah}]`
      );
      setCopied(true);
      playSound("success", { emphasis: "subtle" });
      toast.success("تم نسخ الآية");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      playSound("error", { emphasis: "subtle" });
      toast.error("تعذر نسخ الآية");
    }
  };

  return (
    <aside className="flex h-full w-full flex-col gap-3.5 overflow-y-auto border-s border-[var(--border)] bg-[var(--surface)] px-4 pb-4 pt-5 sm:px-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--ink-2)]">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="text-right">
            <div className="text-[15px] font-semibold leading-tight text-[var(--ink)]">
              الآية {verse.ayah}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--muted)]">
              سورة {verse.surahName}
            </div>
          </div>
        </div>
        <button
          type="button"
          title="إغلاق"
          aria-label="إغلاق لوحة الآية"
          data-ruido="close"
          data-ruido-emphasis="subtle"
          onClick={onClose}
          className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {loading && (
        <div className="flex flex-1 items-center justify-center text-[12.5px] text-[var(--muted)]">
          جارٍ تحميل الآية…
        </div>
      )}

      {!loading && error && (
        <div className="flex flex-1 items-center justify-center text-center text-[12.5px] text-[var(--muted)]">
          {error}
        </div>
      )}

      {!loading && !error && meta && verseText && (
        <>
          <div className="flex flex-col gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-[15px]">
            <p
              dir="rtl"
              className="text-right text-[20px] leading-[1.8] text-[var(--ink)] sm:text-[22px]"
              style={{ fontFamily: "var(--verse-font)" }}
            >
              {verseText}
            </p>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--muted)]">
                سورة {meta.name_arabic} • الآية {verse.ayah}
              </span>
              <button
                type="button"
                title="نسخ الآية"
                aria-label="نسخ الآية"
                onClick={() => void handleCopy()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--muted)]">
                تفسير السعدي
              </span>
              <span className="text-[13.5px] font-semibold text-[var(--ink)]">
                التفسير
              </span>
            </div>
            {tafsirLoading ? (
              <p className="text-[12.5px] text-[var(--muted)]">
                جارٍ تحميل التفسير…
              </p>
            ) : tafsirText ? (
              <>
                <p
                  className="text-right text-[13.5px] leading-[1.9] text-[var(--body-text)]"
                  style={
                    !expanded
                      ? {
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 6,
                          overflow: "hidden",
                        }
                      : undefined
                  }
                >
                  {tafsirText}
                </p>
                {tafsirText.length > 240 && (
                  <button
                    type="button"
                    data-ruido={expanded ? "close" : "open"}
                    data-ruido-emphasis="subtle"
                    onClick={() => setExpanded((prev) => !prev)}
                    className="flex items-center gap-1 self-start text-[11.5px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
                  >
                    <ChevronDown
                      className={`h-3 w-3 text-[var(--muted)] transition-transform ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                    <span>
                      {expanded
                        ? "عرض أقل"
                        : "قراءة المزيد من التفسير"}
                    </span>
                  </button>
                )}
              </>
            ) : (
              <p className="text-[12.5px] text-[var(--muted)]">
                لا يوجد تفسير متاح لهذه الآية.
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-3">
            <div className="mb-2 text-right text-[12.5px] font-semibold text-[var(--ink)]">
              عن السورة
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="text-right">
                <div className="text-[12px] font-semibold text-[var(--ink-2)]">
                  {meta.id}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                  رقم السورة
                </div>
              </div>
              <div className="text-right">
                <div className="text-[12px] font-semibold text-[var(--ink-2)]">
                  {meta.verses_count}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                  عدد الآيات
                </div>
              </div>
              <div className="text-right">
                <div className="text-[12px] font-semibold text-[var(--ink-2)]">
                  {meta.revelation_order}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                  ترتيب النزول
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
