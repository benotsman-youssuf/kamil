import { AlertCircle, Check, Loader2 } from "lucide-react";

export type SaveState = "idle" | "saving" | "saved" | "error";

interface SaveStatusProps {
  state: SaveState;
}

export function SaveStatus({ state }: SaveStatusProps) {
  const effective = state === "idle" ? "saved" : state;

  return (
    <div className="flex items-center gap-1.5 px-1.5 text-xs text-[var(--muted)]">
      {effective === "saving" && (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--muted)]" />
          <span>جارٍ الحفظ…</span>
        </>
      )}
      {effective === "saved" && (
        <>
          <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>محفوظ</span>
        </>
      )}
      {effective === "error" && (
        <>
          <AlertCircle className="h-3.5 w-3.5 text-[var(--destructive)]" />
          <span className="text-[var(--destructive)]">تعذر الحفظ</span>
        </>
      )}
    </div>
  );
}
