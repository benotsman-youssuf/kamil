import { Extension, Mark, mergeAttributes, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const VerseMark = Mark.create({
  name: "verse",

  inclusive: false,

  addAttributes() {
    return {
      surah: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-verse-surah"),
        renderHTML: (attributes) =>
          attributes.surah
            ? { "data-verse-surah": String(attributes.surah) }
            : {},
      },
      ayah: {
        default: null,
        parseHTML: (element) => {
          const value = element.getAttribute("data-verse-ayah");
          return value ? Number(value) : null;
        },
        renderHTML: (attributes) =>
          attributes.ayah
            ? { "data-verse-ayah": String(attributes.ayah) }
            : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-verse-surah]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, { class: "verse-pill" }),
      0,
    ];
  },
});

const verseSelectionKey = new PluginKey<{ key: string | null }>(
  "verseSelection"
);

export function setActiveVerseKey(editor: Editor, key: string | null) {
  editor.view.dispatch(
    editor.state.tr.setMeta(verseSelectionKey, { key })
  );
}

export const VerseSelection = Extension.create({
  name: "verseSelection",

  addProseMirrorPlugins() {
    return [
      new Plugin<{ key: string | null }>({
        key: verseSelectionKey,
        state: {
          init: () => ({ key: null }),
          apply(tr, value) {
            const meta = tr.getMeta(verseSelectionKey) as
              | { key: string | null }
              | undefined;
            if (meta !== undefined) return { key: meta.key };
            return value;
          },
        },
        props: {
          decorations(state) {
            const activeKey = verseSelectionKey.getState(state)?.key;
            if (!activeKey) return null;
            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText) return;
              const verseMark = node.marks.find(
                (mark) => mark.type.name === "verse"
              );
              if (!verseMark) return;
              const nodeKey = `${verseMark.attrs.surah}|${verseMark.attrs.ayah}`;
              if (nodeKey === activeKey) {
                decorations.push(
                  Decoration.inline(pos, pos + node.nodeSize, {
                    class: "verse-pill-active",
                  })
                );
              }
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
