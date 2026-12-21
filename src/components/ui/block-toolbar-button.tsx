"use client";

import * as React from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";

type BlockType = "bulletList" | "orderedList" | "blockquote";

interface BlockToolbarButtonProps {
  editor: Editor;
  blockType: BlockType;
  title: string;
  children: React.ReactNode;
}

export function BlockToolbarButton({
  editor,
  blockType,
  title,
  children,
}: BlockToolbarButtonProps) {
  const active = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => currentEditor.isActive(blockType),
  });

  const handleClick = () => {
    switch (blockType) {
      case "bulletList":
        editor.chain().focus().toggleBulletList().run();
        break;
      case "orderedList":
        editor.chain().focus().toggleOrderedList().run();
        break;
      case "blockquote":
        editor.chain().focus().toggleBlockquote().run();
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
      }`}
    >
      {children}
    </button>
  );
}
