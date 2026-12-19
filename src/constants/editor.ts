import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import { SlashCommand } from "@/components/editor/slash-command";
import { VerseMark, VerseSelection } from "@/components/editor/verse-mark";

export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false },
  }),
  TextAlign.configure({
    types: ["heading", "paragraph"],
    alignments: ["left", "center", "right", "justify"],
    defaultAlignment: "right",
  }),
  TextStyle,
  Color,
  FontSize,
  Placeholder.configure({
    placeholder: "اكتب  /  ﻹدراج آية",
  }),
  VerseMark,
  VerseSelection,
  SlashCommand,
];

export const publicArticleExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: true },
  }),
  TextAlign.configure({
    types: ["heading", "paragraph"],
    alignments: ["left", "center", "right", "justify"],
    defaultAlignment: "right",
  }),
  TextStyle,
  Color,
  FontSize,
  VerseMark,
];
