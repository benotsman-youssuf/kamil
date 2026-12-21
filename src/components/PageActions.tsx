import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MoreHorizontal, Pin, Trash, Pencil, PinOff } from "lucide-react";
import { useState } from "react";
import { db, type Page } from "@/lib/db";
import { buildPublicPath } from "@/lib/publish";
import { playSound } from "@/lib/sound";
import { toast } from "sonner";
import { useNavigate, useParams } from "react-router-dom";

interface PageActionsProps {
    page: Page;
    isActive?: boolean;
}

export function PageActions({ page, isActive }: PageActionsProps) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showRenameDialog, setShowRenameDialog] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [newName, setNewName] = useState(page.name);
    const navigate = useNavigate();
    const { id } = useParams();

    const handleTogglePin = async () => {
        try {
            await db.pages.update(page.id, {
                isPinned: !page.isPinned,
            });
            toast.success(page.isPinned ? "تم إلغاء تثبيت الصفحة" : "تم تثبيت الصفحة");
        } catch (error) {
            playSound("error", { emphasis: "subtle" });
            toast.error("حدث خطأ أثناء تحديث الصفحة");
        }
    };

    const isPublished = Boolean(page.publishedName && page.publishedSlug);
    const publishedPath =
        isPublished && page.publishedName && page.publishedSlug
            ? page.publishedPath ?? buildPublicPath(page.publishedName, page.publishedSlug)
            : null;
    const readablePublishedPath = publishedPath
        ? (() => {
              try {
                  return decodeURIComponent(publishedPath);
              } catch {
                  return publishedPath;
              }
          })()
        : "";

    const handleDelete = async () => {
        if (deleting) return;
        if (page.id === 1) {
            playSound("error", { emphasis: "subtle" });
            toast.error("لا يمكن حذف الصفحة الرئيسية");
            setShowDeleteDialog(false);
            return;
        }
        setDeleting(true);
        setDeleteError(null);
        try {
            if (page.publishedName && page.publishedSlug) {
                const response = await fetch(
                    `/api/published/${encodeURIComponent(page.publishedName)}/${encodeURIComponent(page.publishedSlug)}`,
                    { method: "DELETE" }
                );
                if (!response.ok && response.status !== 404) {
                    throw new Error("delete_published_failed");
                }
            }
            await db.pages.delete(page.id);
            playSound("success", {
                emphasis: isPublished ? "strong" : "subtle",
            });
            toast.success(
                isPublished
                    ? "تم حذف الصفحة والمقال المنشور"
                    : "تم حذف الصفحة بنجاح"
            );
            setShowDeleteDialog(false);

            // Only navigate if we're on the page being deleted
            if (Number(id) === page.id) {
                navigate("/pages/1");
            }
        } catch {
            const message = "تعذر حذف الصفحة أو المقال المنشور. حاول مرة أخرى.";
            playSound("error");
            setDeleteError(message);
            toast.error(message);
        } finally {
            setDeleting(false);
        }
    };

    const handleRename = async () => {
        const nextName = newName.trim();
        if (!nextName) return;
        try {
            await db.pages.update(page.id, {
                name: nextName,
                updatedAt: new Date().toISOString(),
            });
            playSound("success", { emphasis: "subtle" });
            toast.success("تم تغيير اسم الصفحة");
            setShowRenameDialog(false);
        } catch (error) {
            playSound("error", { emphasis: "subtle" });
            toast.error("حدث خطأ أثناء تغيير الاسم");
        }
    };

    return (
        <>
            <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        aria-label="خيارات الصفحة"
                        data-ruido="open"
                        data-ruido-emphasis="subtle"
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] transition-all hover:bg-[var(--surface-2)] xl:h-7 xl:w-7 ${isActive ? "opacity-100" : "opacity-70 xl:opacity-0 xl:group-hover:opacity-100 xl:group-focus-within:opacity-100"}`}
                    >
                        <MoreHorizontal className="h-4 w-4" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem
                        data-ruido="toggle"
                        data-ruido-emphasis="subtle"
                        onClick={handleTogglePin}
                        className="gap-2 cursor-pointer"
                    >
                        {page.isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                        {page.isPinned ? "إلغاء التثبيت" : "تثبيت"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        data-ruido="open"
                        data-ruido-emphasis="subtle"
                        onClick={() => {
                            setNewName(page.name);
                            setShowRenameDialog(true);
                        }}
                        className="gap-2 cursor-pointer"
                    >
                        <Pencil className="h-4 w-4" />
                        إعادة تسمية
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        data-ruido="open"
                        data-ruido-emphasis="subtle"
                        onClick={() => {
                            setDeleteError(null);
                            setShowDeleteDialog(true);
                        }}
                        className="gap-2 text-destructive focus:text-destructive cursor-pointer"
                    >
                        <Trash className="h-4 w-4" />
                        حذف
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <AlertDialog
                open={showDeleteDialog}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen && deleting) return;
                    setShowDeleteDialog(nextOpen);
                    if (nextOpen) setDeleteError(null);
                }}
            >
                <AlertDialogContent dir="rtl" className="border-[var(--border)] bg-[var(--surface)]">
                    <AlertDialogHeader className="text-right sm:text-right">
                        <AlertDialogTitle className="text-right text-[var(--ink)]">
                            {isPublished ? "حذف صفحة منشورة؟" : "هل أنت متأكد؟"}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-right leading-[1.8] text-[var(--muted)]">
                            {isPublished
                                ? `هذه الصفحة منشورة حاليًا على رابط عام. سيتم حذف الصفحة "${page.name}" والمقال المنشور نهائيًا.`
                                : `سيتم حذف الصفحة "${page.name}" بشكل نهائي. لا يمكن التراجع عن هذا الإجراء.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {isPublished && publishedPath && (
                        <a
                            href={publishedPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={publishedPath}
                            className="block break-all rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-left text-[11px] leading-[1.5] text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                            dir="ltr"
                        >
                            {readablePublishedPath}
                        </a>
                    )}
                    {deleteError && (
                        <p role="alert" className="text-right text-xs text-[var(--destructive)]">
                            {deleteError}
                        </p>
                    )}
                    <AlertDialogFooter className="sm:justify-start">
                        <AlertDialogCancel disabled={deleting} className="rounded-lg">
                            إلغاء
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={deleting}
                            onClick={(event) => {
                                event.preventDefault();
                                void handleDelete();
                            }}
                            className="rounded-lg bg-destructive text-white hover:bg-destructive/90"
                        >
                            {deleting
                                ? "جارٍ الحذف…"
                                : isPublished
                                  ? "حذف الصفحة والمقال"
                                  : "حذف"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={showRenameDialog} onOpenChange={setShowRenameDialog}>
                <DialogContent
                    dir="rtl"
                    className="max-w-[calc(100%-2rem)] gap-0 rounded-[18px] border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_24px_70px_rgba(24,25,22,0.18)] sm:max-w-[420px]"
                >
                    <DialogHeader className="gap-1 text-right">
                        <DialogTitle className="text-right text-[17px] font-semibold text-[var(--ink)]">
                            إعادة تسمية الصفحة
                        </DialogTitle>
                        <DialogDescription className="text-right text-xs leading-[1.65] text-[var(--muted)]">
                            أدخل الاسم الجديد للصفحة.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <label
                            htmlFor="rename-page"
                            className="mb-1.5 block text-right text-[11px] font-medium text-[var(--muted)]"
                        >
                            اسم الصفحة
                        </label>
                        <Input
                            id="rename-page"
                            value={newName}
                            autoFocus
                            onChange={(e) => setNewName(e.target.value)}
                            className="h-10 border-[var(--border)] bg-[var(--bg-soft)] text-right text-[13px] text-[var(--ink)]"
                            onKeyDown={(e) => e.key === "Enter" && handleRename()}
                        />
                    </div>
                    <DialogFooter className="flex flex-row items-center justify-end gap-2">
                        <button
                            type="button"
                            data-ruido="close"
                            data-ruido-emphasis="subtle"
                            className="h-9 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-[12.5px] font-medium text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
                            onClick={() => setShowRenameDialog(false)}
                        >
                            إلغاء
                        </button>
                        <button
                            type="button"
                            disabled={!newName.trim()}
                            className="h-9 rounded-[10px] bg-[var(--ink)] px-4 text-[12.5px] font-semibold text-[var(--bg-soft)] transition-opacity hover:opacity-90 disabled:opacity-40"
                            onClick={handleRename}
                        >
                            حفظ
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
