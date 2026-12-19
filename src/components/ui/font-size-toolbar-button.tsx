"use client";

import * as React from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Minus, Plus } from "lucide-react";

const DEFAULT_FONT_SIZE = "21";

const FONT_SIZE_MAP: Record<number, string> = {
  1: "36",
  2: "24",
  3: "20",
};

export function FontSizeToolbarButton({ editor }: { editor: Editor }) {
  const [inputValue, setInputValue] = React.useState(DEFAULT_FONT_SIZE);
  const [isFocused, setIsFocused] = React.useState(false);

  const cursorFontSize = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      const fontSize = currentEditor.getAttributes("textStyle")
        .fontSize as string | undefined;
      if (fontSize) {
        const parsed = Number.parseInt(fontSize, 10);
        if (!Number.isNaN(parsed)) return String(parsed);
      }
      const heading = currentEditor.getAttributes("heading") as {
        level?: number;
      };
      if (
        currentEditor.isActive("heading") &&
        heading.level &&
        FONT_SIZE_MAP[heading.level]
      ) {
        return FONT_SIZE_MAP[heading.level];
      }
      return DEFAULT_FONT_SIZE;
    },
  });

  const displayValue = isFocused ? inputValue : cursorFontSize;

  const applyFontSize = (size: number) => {
    const clamped = Math.max(8, Math.min(100, size));
    editor.chain().focus().setFontSize(`${clamped}px`).run();
  };

  const handleInputChange = () => {
    const newSize = Number.parseInt(inputValue, 10);
    if (Number.isNaN(newSize) || newSize < 8 || newSize > 100) return;
    if (String(newSize) !== cursorFontSize) {
      applyFontSize(newSize);
    }
  };

  const handleFontSizeChange = (delta: number) => {
    const currentSize = Number.parseInt(displayValue, 10);
    const baseSize = Number.isNaN(currentSize) ? 21 : currentSize;
    applyFontSize(baseSize + delta);
  };

  return (
    <div dir="ltr" className="flex items-center gap-0.5">
      <button
        type="button"
        title="تصغير الخط"
        onClick={() => handleFontSizeChange(-1)}
        disabled={Number(displayValue) <= 8}
        className="flex h-8 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        title="حجم الخط"
        value={displayValue}
        onFocus={() => {
          setIsFocused(true);
          setInputValue(cursorFontSize);
        }}
        onBlur={() => {
          setIsFocused(false);
          handleInputChange();
        }}
        onChange={(event) => {
          setInputValue(event.target.value);
          setIsFocused(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            handleInputChange();
            setIsFocused(false);
          }
          if (event.key === "Escape") {
            setIsFocused(false);
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            handleFontSizeChange(1);
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            handleFontSizeChange(-1);
          }
        }}
        className="h-8 w-7 rounded-md bg-transparent text-center text-[12.5px] font-medium text-[var(--ink)] outline-none focus:bg-[var(--surface-2)]"
      />
      <button
        type="button"
        title="تكبير الخط"
        onClick={() => handleFontSizeChange(1)}
        disabled={Number(displayValue) >= 100}
        className="flex h-8 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
