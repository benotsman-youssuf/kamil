import { useState } from "react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { db } from "@/lib/db";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { EMPTY_DOC } from "@/lib/content-migration";
import { playSound } from "@/lib/sound";

interface AddPageDialogProps {
  onNavigate?: () => void;
  triggerClassName?: string;
}

export function AddPageDialog({
  onNavigate,
  triggerClassName = "",
}: AddPageDialogProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const addPage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get("name");

    try {
      if (typeof name === "string") {
        const page = await db.pages.add({
          name,
          description: "",
          content: JSON.stringify(EMPTY_DOC),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        playSound("success", { emphasis: "subtle" });
        toast.success("تمت إضافة الصفحة بنجاح", {
          duration: 1200,
        });
        setOpen(false);
        onNavigate?.();
        navigate(`/pages/${page}`);
      }
    } catch {
      playSound("error", { emphasis: "subtle" });
      toast.error("فشل إضافة الصفحة", {
        duration: 1200,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-ruido="open"
          data-ruido-emphasis="subtle"
          className={`flex w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[13px] font-semibold text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] ${triggerClassName}`}
        >
          <Plus className="h-[15px] w-[15px]" />
          <span>صفحة جديدة</span>
        </button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[420px]" dir="rtl">
        <form onSubmit={addPage}>
          <DialogHeader className="flex flex-col items-end gap-1 text-right">
            <DialogTitle>إضافة صفحة جديدة</DialogTitle>
            <DialogDescription>
              أضف صفحة جديدة إلى مساحة العمل الخاصة بك.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2 text-right">
              <label htmlFor="name" className="text-[12.5px] font-medium text-[var(--ink-2)]">
                اسم الصفحة
              </label>
              <Input
                id="name"
                name="name"
                required
                autoFocus
                className="h-10 border-[var(--border)] bg-[var(--bg-soft)] text-right"
                placeholder="أدخل اسم الصفحة..."
              />
            </div>
          </div>

          <DialogFooter className="mt-2 flex justify-between gap-2">
            <DialogClose asChild>
              <button
                type="button"
                data-ruido="close"
                data-ruido-emphasis="subtle"
                className="h-9 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-[12.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
              >
                إلغاء
              </button>
            </DialogClose>
            <button
              type="submit"
              className="h-9 rounded-[10px] bg-[var(--ink)] px-4 text-[12.5px] font-semibold text-[var(--bg-soft)] transition-opacity hover:opacity-90"
            >
              إضافة الصفحة
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
