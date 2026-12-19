import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  FileText,
  Moon,
  PanelRight,
  Pencil,
  Pin,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { AddPageDialog } from "./AddPageDialog";
import { PageActions } from "./PageActions";
import { usePages } from "@/hooks/use-pages";
import { useSettings } from "@/lib/settings";
import {
  MAX_ACCOUNT_NAME_LENGTH,
  normalizeAccountName,
} from "@/lib/publish";
import { cn } from "@/lib/utils";

interface AppSidebarProps {
  onCollapse?: () => void;
  onNavigate?: () => void;
}

export function AppSidebar({ onCollapse, onNavigate }: AppSidebarProps) {
  const pages = usePages() ?? [];
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, updateSettings, resolvedTheme, toggleTheme } = useSettings();
  const [query, setQuery] = useState("");
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [accountDraft, setAccountDraft] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const accountName = normalizeAccountName(settings.accountName);
  const accountInitial = Array.from(accountName)[0] ?? "ي";

  const openAccountDialog = () => {
    setAccountDraft(accountName);
    setAccountError(null);
    setAccountDialogOpen(true);
  };

  const handleAccountOpenChange = (open: boolean) => {
    setAccountDialogOpen(open);
    if (!open) setAccountError(null);
  };

  const handleSaveAccount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = accountDraft.replace(/\s+/g, " ").trim();
    if (!trimmed) {
      setAccountError("أدخل اسمًا للحساب.");
      return;
    }
    const nextName = normalizeAccountName(trimmed);
    updateSettings({ accountName: nextName });
    setAccountDialogOpen(false);
    setAccountError(null);
    toast.success("تم تحديث اسم الحساب");
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? pages.filter((page) => page.name.toLowerCase().includes(normalizedQuery))
    : pages;
  const pinned = filtered.filter((page) => page.isPinned);
  const recent = filtered.filter((page) => !page.isPinned);

  const renderPage = (page: (typeof pages)[number]) => {
    const active = location.pathname === `/pages/${page.id}`;
    return (
      <div
        key={page.id}
        className={cn(
          "group flex h-10 items-center gap-1.5 rounded-[10px] px-2 transition-colors",
          active
            ? "border border-[var(--border)] bg-[var(--surface)]"
            : "hover:bg-[var(--surface)]/60"
        )}
      >
        <Link
          to={`/pages/${page.id}`}
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-2.5"
          aria-label={`فتح ${page.name}`}
        >
          {page.isPinned ? (
            <Pin
              className={cn(
                "h-[15px] w-[15px] shrink-0",
                active ? "text-[var(--accent)]" : "text-[var(--muted)]"
              )}
            />
          ) : (
            <FileText className="h-[15px] w-[15px] shrink-0 text-[var(--muted)]" />
          )}
          <span
            className={cn(
              "truncate text-[13px]",
              active
                ? "font-semibold text-[var(--ink)]"
                : "font-medium text-[var(--ink-2)]"
            )}
            title={page.name}
          >
            {page.name}
          </span>
        </Link>
        <PageActions page={page} isActive={active} />
      </div>
    );
  };

  return (
    <aside className="flex h-full w-full flex-col gap-3.5 overflow-hidden border-e border-[var(--border)] bg-[var(--sidebar)] px-4 pb-4 pt-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="كمّل"
            className="h-[30px] w-[30px] rounded-[8px] object-cover"
            draggable={false}
          />
          <span className="font-display text-[21px] font-bold leading-none text-[var(--ink)]">
            كمّل
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="الإعدادات"
            aria-label="الإعدادات"
            onClick={() => {
              onNavigate?.();
              navigate("/settings");
            }}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={
              resolvedTheme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"
            }
            aria-label="تبديل المظهر"
            onClick={toggleTheme}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-[17px] w-[17px]" />
            )}
          </button>
          <button
            type="button"
            title="طي الشريط الجانبي"
            aria-label="طي الشريط الجانبي"
            onClick={onCollapse}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <PanelRight className="h-[17px] w-[17px]" />
          </button>
        </div>
      </div>

      <AddPageDialog />

      <div className="flex h-[34px] items-center gap-2 rounded-[10px] px-2 text-[var(--muted)] focus-within:bg-[var(--surface)]">
        <Search className="h-[15px] w-[15px] shrink-0" />
        <input
          ref={searchRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث في الصفحات…"
          className="h-full min-w-0 flex-1 bg-transparent text-right text-[12.5px] text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
        />
        <kbd className="shrink-0 text-[10.5px] font-sans text-[var(--muted)]">
          ⌘K
        </kbd>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {pinned.length > 0 && (
          <>
            <div className="px-1 text-right text-[11.5px] font-semibold text-[var(--muted)]">
              مثبتة
            </div>
            <div className="mb-1 flex flex-col gap-0.5">
              {pinned.map(renderPage)}
            </div>
          </>
        )}
        {recent.length > 0 && (
          <>
            <div className="px-1 text-right text-[11.5px] font-semibold text-[var(--muted)]">
              الأخيرة
            </div>
            <div className="flex flex-col gap-0.5">
              {recent.map(renderPage)}
            </div>
          </>
        )}
        {filtered.length === 0 && (
          <div className="px-2 py-8 text-center text-xs text-[var(--muted)]">
            {normalizedQuery ? "لا توجد نتائج" : "لا توجد صفحات بعد"}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-[var(--border)] pt-3">
        <button
          type="button"
          title="تعديل اسم الحساب"
          aria-label="تعديل اسم الحساب"
          onClick={openAccountDialog}
          className="group flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-right transition-colors hover:bg-[var(--surface)]/70"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent)]">
            {accountInitial}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-semibold text-[var(--ink)]">
              {accountName}
            </span>
            <span className="block truncate text-[10.5px] text-[var(--muted)]">
              حساب محلي
            </span>
          </span>
          <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--muted)] opacity-70 transition-opacity group-hover:opacity-100" />
        </button>
      </div>

      <Dialog open={accountDialogOpen} onOpenChange={handleAccountOpenChange}>
        <DialogContent
          dir="rtl"
          className="max-w-[calc(100%-2rem)] gap-0 overflow-hidden rounded-[18px] border-[var(--border)] bg-[var(--surface)] p-0 shadow-[0_24px_70px_rgba(24,25,22,0.18)] sm:max-w-[420px]"
        >
          <form onSubmit={handleSaveAccount} className="p-5">
            <DialogTitle className="text-right text-[17px] font-semibold leading-snug text-[var(--ink)]">
              تعديل اسم الحساب
            </DialogTitle>
            <DialogDescription className="mt-1 text-right text-xs leading-[1.65] text-[var(--muted)]">
              يظهر هذا الاسم في الشريط الجانبي وعلى روابط المقالات التي تنشرها من الآن.
            </DialogDescription>

            <div className="mt-4 flex flex-col gap-1.5">
              <label
                htmlFor="account-name"
                className="text-right text-[11px] font-medium text-[var(--muted)]"
              >
                اسم الحساب
              </label>
              <Input
                id="account-name"
                value={accountDraft}
                onChange={(event) => {
                  setAccountDraft(event.target.value);
                  if (accountError) setAccountError(null);
                }}
                autoFocus
                maxLength={MAX_ACCOUNT_NAME_LENGTH}
                placeholder="أدخل اسم الحساب"
                className="h-10 border-[var(--border)] bg-[var(--bg-soft)] text-right text-[13px] text-[var(--ink)]"
              />
              {accountError && (
                <p role="alert" className="text-right text-[11px] text-[var(--destructive)]">
                  {accountError}
                </p>
              )}
            </div>

            <DialogFooter className="mt-5 flex flex-row items-center justify-end gap-2">
              <DialogClose asChild>
                <button
                  type="button"
                  className="h-9 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-[12.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
                >
                  إلغاء
                </button>
              </DialogClose>
              <button
                type="submit"
                className="h-9 rounded-[10px] bg-[var(--ink)] px-4 text-[12.5px] font-semibold text-[var(--bg-soft)] transition-opacity hover:opacity-90"
              >
                حفظ الاسم
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
