import type { Editor } from "@tiptap/core";
import { MarkToolbarButton } from "@/components/ui/mark-toolbar-button";
import { AlignToolbarButton } from "@/components/ui/align-toolbar-button";
import { HeadingToolbarButton } from "@/components/ui/heading-toolbar-button";
import { BlockToolbarButton } from "@/components/ui/block-toolbar-button";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Quote,
  Underline,
} from "lucide-react";

interface EditorToolbarProps {
  className?: string;
  editor: Editor;
}

export function EditorToolbar({ className = "", editor }: EditorToolbarProps) {
  return (
    <div
      className={`flex max-w-full items-center gap-0.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1 shadow-[0_6px_20px_rgba(24,25,22,0.07)] ${className}`}
      role="toolbar"
      aria-label="تنسيق النص"
    >
      <HeadingToolbarButton editor={editor} />
      <span className="mx-1 h-5 w-px shrink-0 bg-[var(--border)]" />
      <MarkToolbarButton editor={editor} nodeType="bold" title="عريض">
        <Bold className="h-[17px] w-[17px]" />
      </MarkToolbarButton>
      <MarkToolbarButton editor={editor} nodeType="italic" title="مائل">
        <Italic className="h-[17px] w-[17px]" />
      </MarkToolbarButton>
      <MarkToolbarButton editor={editor} nodeType="underline" title="تسطير">
        <Underline className="h-[17px] w-[17px]" />
      </MarkToolbarButton>
      <span className="mx-1 h-5 w-px shrink-0 bg-[var(--border)]" />
      <BlockToolbarButton editor={editor} blockType="bulletList" title="قائمة نقطية">
        <List className="h-[17px] w-[17px]" />
      </BlockToolbarButton>
      <BlockToolbarButton editor={editor} blockType="orderedList" title="قائمة مرقمة">
        <ListOrdered className="h-[17px] w-[17px]" />
      </BlockToolbarButton>
      <BlockToolbarButton editor={editor} blockType="blockquote" title="اقتباس">
        <Quote className="h-[17px] w-[17px]" />
      </BlockToolbarButton>
      <span className="mx-1 h-5 w-px shrink-0 bg-[var(--border)]" />
      <AlignToolbarButton editor={editor} />
    </div>
  );
}
