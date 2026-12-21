import type { Editor } from "@tiptap/core";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download } from "lucide-react";
import {
  exportToJSON,
  exportToHTML,
  exportToMarkdown,
  exportToPDF,
} from "@/lib/utils/export";
import { toast } from "sonner";
import { db } from "@/lib/db";
import { useParams } from "react-router-dom";
import { useEffect, useState } from "react";

interface ExportDropdownProps {
  editor: Editor;
  className?: string;
  showText?: boolean;
  triggerClassName?: string;
  menuSide?: "top" | "right" | "bottom" | "left";
  onAction?: () => void;
}

const DEFAULT_TRIGGER_CLASS =
  "h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px] font-semibold text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] sm:gap-2 sm:px-3";

export function ExportDropdown({
  editor,
  className = "",
  showText = true,
  triggerClassName = DEFAULT_TRIGGER_CLASS,
  menuSide = "bottom",
  onAction,
}: ExportDropdownProps) {
  const { id } = useParams();
  const [pageName, setPageName] = useState<string>("document");

  useEffect(() => {
    if (id) {
      db.pages.get(Number(id)).then((page) => {
        if (page?.name) setPageName(page.name);
      });
    }
  }, [id]);

  const handleExport = (type: "pdf" | "json" | "html" | "markdown") => {
    if (!editor) return;
    const content = editor.getJSON();

    switch (type) {
      case "pdf":
        exportToPDF(content, pageName);
        toast.success("تم فتح نافذة الطباعة لحفظ PDF");
        break;
      case "json":
        exportToJSON(content, pageName);
        toast.success("تم تصدير الملف بصيغة JSON");
        break;
      case "html":
        exportToHTML(content, pageName);
        toast.success("تم تصدير الملف بصيغة HTML");
        break;
      case "markdown":
        exportToMarkdown(content, pageName);
        toast.success("تم تصدير الملف بصيغة Markdown");
        break;
    }
    onAction?.();
  };

  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="تصدير"
          data-ruido="open"
          data-ruido-emphasis="subtle"
          className={`flex cursor-pointer items-center justify-center ${triggerClassName} ${className}`}
        >
          <Download className="h-4 w-4" />
          {showText && <span>تصدير</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={menuSide}
        align="end"
        className="min-w-[170px] rounded-xl border-[var(--border)] bg-[var(--surface)] p-1"
      >
        <DropdownMenuItem
          data-ruido="notify"
          data-ruido-emphasis="subtle"
          onClick={() => handleExport("pdf")}
          className="cursor-pointer rounded-lg"
        >
          تصدير بصيغة PDF
        </DropdownMenuItem>
        <DropdownMenuItem
          data-ruido="notify"
          data-ruido-emphasis="subtle"
          onClick={() => handleExport("json")}
          className="cursor-pointer rounded-lg"
        >
          تصدير بصيغة JSON
        </DropdownMenuItem>
        <DropdownMenuItem
          data-ruido="notify"
          data-ruido-emphasis="subtle"
          onClick={() => handleExport("html")}
          className="cursor-pointer rounded-lg"
        >
          تصدير بصيغة HTML
        </DropdownMenuItem>
        <DropdownMenuItem
          data-ruido="notify"
          data-ruido-emphasis="subtle"
          onClick={() => handleExport("markdown")}
          className="cursor-pointer rounded-lg"
        >
          تصدير بصيغة Markdown
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
