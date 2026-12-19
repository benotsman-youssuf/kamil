import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  pickCheapestGeminiModel,
  type GeminiModelInfo,
} from "@/lib/assistant";
import {
  EDITOR_FONTS,
  HIGHLIGHT_COLORS,
  VERSE_FONTS,
  useSettings,
  type ThemeMode,
  type ToolbarMode,
} from "@/lib/settings";

type SelectOption = string | { value: string; label: string };

type TokenStatus = "idle" | "testing" | "valid" | "invalid" | "error";

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-[var(--ink)]" : "bg-[var(--surface-2)]"
      }`}
    >
      <span
        className={`absolute top-[3px] h-3.5 w-3.5 rounded-full transition-all ${
          checked
            ? "right-[3px] bg-[var(--bg-soft)]"
            : "left-[3px] bg-[var(--muted)]"
        }`}
      />
    </button>
  );
}

function SelectField({
  value,
  options,
  onChange,
  label,
  disabled = false,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
}) {
  const normalized = options.map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : option
  );
  return (
    <div className="relative w-full sm:w-[240px]">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full appearance-none truncate rounded-[9px] border border-[var(--border)] bg-[var(--surface)] px-3 pl-8 text-right text-[12.5px] font-medium text-[var(--ink)] outline-none transition-colors hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {normalized.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
    </div>
  );
}

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "فاتح" },
  { value: "dark", label: "داكن" },
  { value: "system", label: "حسب النظام" },
];

const TOOLBAR_OPTIONS: { value: ToolbarMode; label: string }[] = [
  { value: "fixed", label: "ثابت" },
  { value: "floating", label: "عائم" },
];

export default function Settings() {
  const navigate = useNavigate();
  const { settings, updateSettings } = useSettings();
  const [showKey, setShowKey] = useState(false);
  const [, setModels] = useState<GeminiModelInfo[]>([]);
  const [tokenStatus, setTokenStatus] = useState<TokenStatus>("idle");
  const [tokenMessage, setTokenMessage] = useState("");
  const requestRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const runTest = useCallback(
    async (rawToken: string) => {
      const token = rawToken.trim();
      if (requestRef.current) {
        requestRef.current.abort();
        requestRef.current = null;
      }
      if (!token) {
        setTokenStatus("idle");
        setTokenMessage("");
        setModels([]);
        return;
      }

      const controller = new AbortController();
      requestRef.current = controller;
      setTokenStatus("testing");
      setTokenMessage("");

      try {
        const response = await fetch("/api/gemini/models", {
          method: "GET",
          headers: { "x-gemini-key": token },
          cache: "no-store",
          signal: controller.signal,
        });

        let payload: { models?: unknown; error?: unknown } = {};
        try {
          payload = (await response.json()) as {
            models?: unknown;
            error?: unknown;
          };
        } catch {
          payload = {};
        }

        if (controller.signal.aborted) return;

        if (!response.ok) {
          const code =
            typeof payload.error === "string" ? payload.error : "unknown";
          setModels([]);
          if (code === "invalid_api_key") {
            setTokenStatus("invalid");
            setTokenMessage(
              "مفتاح Gemini غير صالح أو غير مصرح به. تأكد من نسخه كاملًا."
            );
          } else if (code === "rate_limited") {
            setTokenStatus("error");
            setTokenMessage(
              "المفتاح مقبول لكن تم تجاوز حد الطلبات مؤقتًا. أعد المحاولة بعد قليل."
            );
          } else if (code === "no_models") {
            setTokenStatus("error");
            setTokenMessage(
              "لم يتم العثور على نماذج Gemini متاحة لهذا المفتاح."
            );
          } else {
            setTokenStatus("error");
            setTokenMessage(
              "تعذر الاتصال بخدمة Gemini. تحقق من اتصالك ثم أعد المحاولة."
            );
          }
          return;
        }

        const rawModels = Array.isArray(payload.models) ? payload.models : [];
        const loaded: GeminiModelInfo[] = [];
        for (const item of rawModels) {
          if (!item || typeof item !== "object") continue;
          const record = item as { id?: unknown; displayName?: unknown };
          if (typeof record.id !== "string" || !record.id.trim()) continue;
          loaded.push({
            id: record.id.trim(),
            displayName:
              typeof record.displayName === "string" &&
              record.displayName.trim()
                ? record.displayName.trim()
                : record.id.trim(),
            inputPrice:
              typeof (record as { inputPrice?: unknown }).inputPrice ===
              "number"
                ? (record as { inputPrice: number }).inputPrice
                : undefined,
            outputPrice:
              typeof (record as { outputPrice?: unknown }).outputPrice ===
              "number"
                ? (record as { outputPrice: number }).outputPrice
                : undefined,
          });
        }

        if (loaded.length === 0) {
          setModels([]);
          setTokenStatus("error");
          setTokenMessage(
            "لم يتم العثور على نماذج Gemini متاحة لهذا المفتاح."
          );
          return;
        }

        setModels(loaded);
        setTokenStatus("valid");
        setTokenMessage(
          `تم التحقق من المفتاح وتحميل ${loaded.length} نموذجًا.`
        );

        const cheapest = pickCheapestGeminiModel(loaded);
        if (cheapest && settingsRef.current.geminiModel !== cheapest.id) {
          updateSettings({ geminiModel: cheapest.id });
        }
      } catch {
        if (controller.signal.aborted) return;
        setModels([]);
        setTokenStatus("error");
        setTokenMessage(
          "تعذر الاتصال بخدمة Gemini. تحقق من اتصالك ثم أعد المحاولة."
        );
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
        }
      }
    },
    [updateSettings]
  );

  useEffect(() => {
    if (requestRef.current) {
      requestRef.current.abort();
      requestRef.current = null;
    }
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const trimmed = settings.geminiToken.trim();
    setModels([]);
    setTokenMessage("");
    if (!trimmed) {
      setTokenStatus("idle");
      return;
    }

    setTokenStatus("testing");
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void runTest(trimmed);
    }, 500);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [settings.geminiToken, runTest]);

  useEffect(() => {
    return () => {
      if (requestRef.current) {
        requestRef.current.abort();
        requestRef.current = null;
      }
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, []);

  const handleManualTest = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    void runTest(settings.geminiToken);
  };

  const hasToken = Boolean(settings.geminiToken.trim());
  let statusLabel = "لم تتم إضافة مفتاح Gemini بعد";
  let statusDotClass = "bg-[var(--muted)]";
  if (hasToken) {
    if (tokenStatus === "testing") {
      statusLabel = "جارٍ التحقق من المفتاح…";
    } else if (tokenStatus === "valid") {
      statusLabel = "متصل بـ Google Gemini";
      statusDotClass = "bg-[var(--accent)]";
    } else if (tokenStatus === "invalid") {
      statusLabel = "مفتاح Gemini غير صالح";
      statusDotClass = "bg-[var(--destructive)]";
    } else if (tokenStatus === "error") {
      statusLabel = "تعذر التحقق من Gemini";
      statusDotClass = "bg-[var(--destructive)]";
    } else {
      statusLabel = "لم يتم التحقق من المفتاح بعد";
    }
  }

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/pages/1");
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen overflow-y-auto bg-[var(--bg)] px-4 py-8 text-[var(--ink)] sm:px-6 sm:py-14"
    >
      <div className="settings-enter mx-auto flex w-full max-w-[780px] flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <div className="text-right">
            <h1 className="font-display text-[22px] font-bold leading-tight text-[var(--ink)] sm:text-[26px]">
              الإعدادات
            </h1>
            <p className="mt-1 text-[12px] text-[var(--muted)] sm:text-[12.5px]">
              خصّص تجربة الكتابة والآيات.
            </p>
          </div>
          <button
            type="button"
            onClick={handleBack}
            className="flex h-[34px] shrink-0 items-center gap-1.5 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11.5px] text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] sm:px-3 sm:text-[12px]"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>العودة للمحرر</span>
          </button>
        </header>

        <main className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 sm:px-6">
          <section className="flex flex-col gap-3 border-b border-[var(--border)] py-4">
            <div className="flex items-center justify-between gap-4">
              <div className="text-right">
                <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">
                  المساعد الذكي
                </h2>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={`h-[5px] w-[5px] rounded-full ${statusDotClass}`}
                  />
                  <span className="text-[10.5px] text-[var(--muted)]">
                    {statusLabel}
                  </span>
                </div>
              </div>
              <ToggleSwitch
                label="تفعيل المساعد الذكي"
                checked={settings.assistantEnabled}
                onChange={(assistantEnabled) =>
                  updateSettings({ assistantEnabled })
                }
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gemini-key"
                className="text-right text-[11px] text-[var(--muted)]"
              >
                مفتاح Google Gemini
              </label>
              <div className="flex h-[42px] items-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-soft)] px-2.5 transition-colors focus-within:border-[var(--border-strong)]">
                <input
                  id="gemini-key"
                  dir="ltr"
                  type={showKey ? "text" : "password"}
                  value={settings.geminiToken}
                  onChange={(event) =>
                    updateSettings({ geminiToken: event.target.value })
                  }
                  placeholder="AIzaSy... أو AQ..."
                  autoComplete="off"
                  spellCheck={false}
                  className="h-full min-w-0 flex-1 bg-transparent text-left text-[12px] text-[var(--ink-2)] outline-none placeholder:text-[var(--muted)]"
                />
                <button
                  type="button"
                  title={showKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                  aria-label={showKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                  onClick={() => setShowKey((prev) => !prev)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-right text-[10.5px] text-[var(--muted)]">
                  يُحفظ المفتاح على جهازك فقط.
                </p>
                <button
                  type="button"
                  onClick={handleManualTest}
                  disabled={!hasToken || tokenStatus === "testing"}
                  className="flex h-[28px] shrink-0 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {tokenStatus === "testing" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  <span>
                    {tokenStatus === "testing"
                      ? "جارٍ الاختبار…"
                      : tokenStatus === "valid"
                        ? "إعادة الاختبار"
                        : "اختبار المفتاح"}
                  </span>
                </button>
              </div>
              {hasToken && tokenStatus !== "testing" && tokenMessage && (
                <p
                  role={tokenStatus === "valid" ? "status" : "alert"}
                  className={`text-right text-[10.5px] leading-[1.7] ${
                    tokenStatus === "valid"
                      ? "text-[var(--accent)]"
                      : "text-[var(--destructive)]"
                  }`}
                >
                  {tokenMessage}
                </p>
              )}
            </div>

          </section>

          <section className="flex flex-col gap-3 border-b border-[var(--border)] py-4">
            <h2 className="text-right text-[13.5px] font-semibold text-[var(--ink)]">
              الخطوط والألوان
            </h2>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="text-[12.5px] text-[var(--ink-2)]">
                خط التحرير
              </span>
              <SelectField
                label="خط التحرير"
                value={settings.editorFont}
                options={EDITOR_FONTS}
                onChange={(editorFont) => updateSettings({ editorFont })}
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="text-[12.5px] text-[var(--ink-2)]">
                خط الآيات
              </span>
              <SelectField
                label="خط الآيات"
                value={settings.verseFont}
                options={VERSE_FONTS}
                onChange={(verseFont) => updateSettings({ verseFont })}
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="text-[12.5px] text-[var(--ink-2)]">
                لون تظليل الآيات
              </span>
              <div className="flex w-full flex-wrap items-center justify-start gap-1.5 sm:w-[240px] sm:justify-end">
                {[...HIGHLIGHT_COLORS].reverse().map((color) => {
                  const selected =
                    settings.verseHighlight.toLowerCase() ===
                    color.value.toLowerCase();
                  return (
                    <button
                      key={color.value}
                      type="button"
                      title={color.name}
                      aria-label={color.name}
                      aria-pressed={selected}
                      onClick={() =>
                        updateSettings({ verseHighlight: color.value })
                      }
                      className={`flex h-[26px] w-[26px] items-center justify-center rounded-full transition-transform hover:scale-105 ${
                        selected
                          ? "border-2 border-[var(--ink)]"
                          : "border border-transparent"
                      }`}
                      style={{ backgroundColor: color.value }}
                    >
                      {selected && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-3 py-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="text-[12.5px] text-[var(--ink-2)]">
                سمة التطبيق
              </span>
              <div className="flex h-9 w-full items-center gap-0.5 rounded-[9px] bg-[var(--surface-2)] p-0.5 sm:w-[240px]">
                {THEME_OPTIONS.map((option) => {
                  const active = settings.theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => updateSettings({ theme: option.value })}
                      className={`flex h-8 flex-1 items-center justify-center rounded-[7px] text-[11.5px] transition-colors ${
                        active
                          ? "border border-[var(--border)] bg-[var(--surface)] font-semibold text-[var(--ink)]"
                          : "font-medium text-[var(--ink-2)]"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="text-[12.5px] text-[var(--ink-2)]">
                شريط الأدوات
              </span>
              <div className="flex h-9 w-full items-center gap-0.5 rounded-[9px] bg-[var(--surface-2)] p-0.5 sm:w-[240px]">
                {TOOLBAR_OPTIONS.map((option) => {
                  const active = settings.toolbarMode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        updateSettings({ toolbarMode: option.value })
                      }
                      className={`flex h-8 flex-1 items-center justify-center rounded-[7px] text-[11.5px] transition-colors ${
                        active
                          ? "border border-[var(--border)] bg-[var(--surface)] font-semibold text-[var(--ink)]"
                          : "font-medium text-[var(--ink-2)]"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </main>

        <p className="text-right text-[11px] text-[var(--muted)]">
          تُحفظ التغييرات تلقائياً على جهازك.
        </p>
      </div>
    </div>
  );
}
