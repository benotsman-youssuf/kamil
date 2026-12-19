import type { Editor } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react/menus";
import { EditorToolbar } from "./EditorToolbar";
import { EditorContent } from "./EditorContent";
import { useSettings } from "@/lib/settings";

interface EditorLayoutProps {
  className?: string;
  editor: Editor;
}

export function EditorLayout({ className = "", editor }: EditorLayoutProps) {
  const { settings } = useSettings();
  const isFloating = settings.toolbarMode === "floating";

  return (
    <div className={`flex w-full flex-col items-center gap-[18px] ${className}`}>
      {!isFloating && <EditorToolbar editor={editor} />}

      {isFloating && (
        <BubbleMenu
          editor={editor}
          options={{
            placement: "top",
            offset: 8,
          }}
          className="z-50"
          shouldShow={({ editor: currentEditor, view, state, from, to }) => {
            if (!view.hasFocus() || !currentEditor.isEditable) return false;
            if (state.selection.empty) return false;
            return state.doc.textBetween(from, to).trim().length > 0;
          }}
        >
          <EditorToolbar editor={editor} />
        </BubbleMenu>
      )}

      <EditorContent editor={editor} />
    </div>
  );
}
