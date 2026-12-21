"use client";

import * as React from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";

type MarkType = "bold" | "italic" | "underline";

interface MarkToolbarButtonProps {
  editor: Editor;
  nodeType: MarkType;
  title?: string;
  className?: string;
  children: React.ReactNode;
}

export function MarkToolbarButton({
  editor,
  nodeType,
  title,
  className = "",
  children,
}: MarkToolbarButtonProps) {
  const active = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => currentEditor.isActive(nodeType),
  });

  const handleClick = () => {
    switch (nodeType) {
      case "bold":
        editor.chain().focus().toggleBold().run();
        break;
      case "italic":
        editor.chain().focus().toggleItalic().run();
        break;
      case "underline":
        editor.chain().focus().toggleUnderline().run();
        break;
    }
  };

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      data-ruido=""
      data-ruido-emphasis="subtle"
      aria-pressed={active}
      onClick={handleClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-2)] ${
        active
          ? "bg-[var(--surface-2)] text-[var(--ink)]"
          : "text-[var(--ink-2)]"
      } ${className}`}
    >
      {children}
    </button>
  );
}
