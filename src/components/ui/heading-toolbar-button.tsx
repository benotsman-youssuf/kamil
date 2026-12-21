"use client";

import * as React from "react";
import type { Editor } from "@tiptap/core";
import type { DropdownMenuProps } from "@radix-ui/react-dropdown-menu";
import { useEditorState } from "@tiptap/react";
import {
  ChevronDown,
  Heading1,
  Heading2,
  Heading3,
  Pilcrow,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type BlockType = "paragraph" | "h1" | "h2" | "h3";

const items: {
  icon: React.ComponentType<{ className?: string }>;
  value: BlockType;
  label: string;
}[] = [
  { icon: Pilcrow, value: "paragraph", label: "نص عادي" },
  { icon: Heading1, value: "h1", label: "عنوان 1" },
  { icon: Heading2, value: "h2", label: "عنوان 2" },
  { icon: Heading3, value: "h3", label: "عنوان 3" },
];

export function HeadingToolbarButton({
  editor,
  ...props
}: DropdownMenuProps & { editor: Editor }) {
  const [open, setOpen] = React.useState(false);

  const value = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      if (currentEditor.isActive("heading", { level: 1 })) return "h1";
      if (currentEditor.isActive("heading", { level: 2 })) return "h2";
      if (currentEditor.isActive("heading", { level: 3 })) return "h3";
      return "paragraph";
    },
  });

  const current =
    items.find((item) => item.value === value)?.icon ?? Pilcrow;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={setOpen}
      modal={false}
      dir="rtl"
      {...props}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="نمط النص"
          aria-label="نمط النص"
          data-ruido="open"
          data-ruido-emphasis="subtle"
          className={`flex h-8 items-center gap-1 rounded-lg px-2 transition-colors hover:bg-[var(--surface-2)] ${
            open ? "bg-[var(--surface-2)] text-[var(--ink)]" : "text-[var(--ink-2)]"
          }`}
        >
          {React.createElement(current, { className: "h-4 w-4" })}
          <ChevronDown className="h-3 w-3 text-[var(--muted)]" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="min-w-[140px] rounded-lg border-[var(--border)] bg-[var(--surface)] p-1"
        align="start"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(nextValue) => {
            const next = nextValue as BlockType;
            if (next === "paragraph") {
              editor.chain().focus().setParagraph().run();
              return;
            }
            const level = Number(next.slice(1)) as 1 | 2 | 3;
            editor.chain().focus().setHeading({ level }).run();
          }}
        >
          {items.map(({ icon: Icon, value: itemValue, label }) => (
            <DropdownMenuRadioItem
              key={itemValue}
              value={itemValue}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[12.5px] text-[var(--ink-2)]"
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
