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
            setDeleteError(message);
            toast.error(message);
        } finally {
            setDeleting(false);
        }
    };

    const handleRename = async () => {
        if (!newName.trim()) return;
        try {
            await db.pages.update(page.id, {
                name: newName,
                updatedAt: new Date().toISOString(),
            });
            toast.success("تم تغيير اسم الصفحة");
            setShowRenameDialog(false);
        } catch (error) {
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
                        className={`flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-all hover:bg-[var(--surface-2)] ${isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                    >
                        <MoreHorizontal className="h-4 w-4" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleTogglePin} className="gap-2 cursor-pointer">
                        {page.isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                        {page.isPinned ? "إلغاء التثبيت" : "تثبيت"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setShowRenameDialog(true)} className="gap-2 cursor-pointer">
                        <Pencil className="h-4 w-4" />
                        إعادة تسمية
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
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
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>إعادة تسمية الصفحة</DialogTitle>
                        <DialogDescription>
                            أدخل الاسم الجديد للصفحة.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <Input
                            id="name"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="col-span-3"
                            onKeyDown={(e) => e.key === "Enter" && handleRename()}
                        />
                    </div>
                    <DialogFooter>
                        <button
                            type="button"
                            className="h-9 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 text-[12.5px] font-medium text-[var(--ink-2)]"
                            onClick={() => setShowRenameDialog(false)}
                        >
                            إلغاء
                        </button>
                        <button
                            type="button"
                            className="h-9 rounded-[10px] bg-[var(--ink)] px-4 text-[12.5px] font-semibold text-[var(--bg-soft)]"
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
