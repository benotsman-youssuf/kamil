"use client";

import * as React from "react";
import type { Editor } from "@tiptap/core";
import type { DropdownMenuProps } from "@radix-ui/react-dropdown-menu";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  ChevronDown,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Alignment = "left" | "center" | "right" | "justify";

const items: {
  icon: React.ComponentType<{ className?: string }>;
  value: Alignment;
  label: string;
}[] = [
  { icon: AlignRightIcon, value: "right", label: "محاذاة لليمين" },
  { icon: AlignCenterIcon, value: "center", label: "توسيط" },
  { icon: AlignLeftIcon, value: "left", label: "محاذاة لليسار" },
  { icon: AlignJustifyIcon, value: "justify", label: "ضبط" },
];

export function AlignToolbarButton({
  editor,
  ...props
}: DropdownMenuProps & { editor: Editor }) {
  const [open, setOpen] = React.useState(false);
  const value = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      for (const item of items) {
        if (currentEditor.isActive({ textAlign: item.value })) {
          return item.value;
        }
      }
      const paragraphAlign = currentEditor.getAttributes("paragraph")
        .textAlign as Alignment | undefined;
      if (paragraphAlign) return paragraphAlign;
      const headingAlign = currentEditor.getAttributes("heading")
        .textAlign as Alignment | undefined;
      if (headingAlign) return headingAlign;
      return "right" as Alignment;
    },
  });

  const IconValue =
    items.find((item) => item.value === value)?.icon ?? AlignRightIcon;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false} {...props}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="المحاذاة"
          aria-label="المحاذاة"
          data-ruido="open"
          data-ruido-emphasis="subtle"
          className="flex h-8 items-center gap-1 rounded-lg px-2 text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)]"
        >
          <IconValue className="h-4 w-4" />
          <ChevronDown className="h-3 w-3 text-[var(--muted)]" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="min-w-10 rounded-lg border-[var(--border)] bg-[var(--surface)] p-1"
        align="start"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(nextValue) => {
            editor
              .chain()
              .focus()
              .setTextAlign(nextValue as Alignment)
              .run();
          }}
        >
          {items.map(({ icon: Icon, value: itemValue, label }) => (
            <DropdownMenuRadioItem
              key={itemValue}
              value={itemValue}
              title={label}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[var(--ink-2)]"
            >
              <Icon className="h-4 w-4" />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
