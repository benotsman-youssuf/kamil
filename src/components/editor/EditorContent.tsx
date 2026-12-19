import type { Editor } from "@tiptap/core";
import { EditorContent as TiptapEditorContent } from "@tiptap/react";

interface EditorContentProps {
  editor: Editor;
  className?: string;
}

export function EditorContent({ editor, className = "" }: EditorContentProps) {
  return (
    <div className={`w-full ${className}`}>
      <TiptapEditorContent editor={editor} />
    </div>
  );
}
