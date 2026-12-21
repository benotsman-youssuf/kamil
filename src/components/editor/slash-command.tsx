import * as React from "react";
import { Extension, type JSONContent } from "@tiptap/core";
import Suggestion, {
  type SuggestionOptions,
  type SuggestionProps,
} from "@tiptap/suggestion";
import { ReactRenderer } from "@tiptap/react";
import createFuzzySearch, { type HighlightRanges } from "@nozbe/microfuzz";
import { Highlight } from "@nozbe/microfuzz/react";
import { shift } from "@floating-ui/dom";
import { playSound } from "@/lib/sound";

export interface Aya {
  id?: number;
  surah: string;
  aya: number;
  textNoTashkeel: string;
  textMinTashkeel?: string;
  textTashkeel: string;
}

export interface SlashItem {
  item: Aya;
  highlightRanges: HighlightRanges | null;
}

let quranPromise: Promise<Aya[]> | null = null;

function loadQuran(): Promise<Aya[]> {
  if (!quranPromise) {
    quranPromise = (async () => {
      try {
        const response = await fetch(import.meta.env.VITE_DATA_URL);
        if (!response.ok) {
          console.error("Failed to load quran data");
          return [];
        }
        const data: unknown = await response.json();
        return Array.isArray(data) ? (data as Aya[]) : [];
      } catch (error) {
        console.error("Failed to load quran data", error);
        return [];
      }
    })();
  }
  return quranPromise;
}

type FuzzySearcher = ReturnType<typeof createFuzzySearch<Aya>>;

let fuzzyPromise: Promise<FuzzySearcher | null> | null = null;

function getFuzzySearcher(): Promise<FuzzySearcher | null> {
  if (!fuzzyPromise) {
    fuzzyPromise = loadQuran().then((quran) => {
      if (quran.length === 0) return null;
      return createFuzzySearch<Aya>(quran, {
        getText: (item) => [item.textNoTashkeel],
      });
    });
  }
  return fuzzyPromise;
}

async function searchQuran(query: string): Promise<SlashItem[]> {
  const fuzzySearch = await getFuzzySearcher();
  if (!fuzzySearch) return [];
  return fuzzySearch(query)
    .slice(0, 10)
    .map((result) => ({
      item: result.item,
      highlightRanges: (result.matches[0] as HighlightRanges | null) ?? null,
    }));
}

type SlashListProps = {
  items: SlashItem[];
  command: (item: SlashItem) => void;
};

export class SlashCommandList extends React.Component<
  SlashListProps,
  { selectedIndex: number }
> {
  state = { selectedIndex: 0 };

  componentDidUpdate(prevProps: SlashListProps) {
    if (prevProps.items !== this.props.items) {
      this.setState({ selectedIndex: 0 });
    }
  }

  private selectItem(index: number) {
    const item = this.props.items[index];
    if (item) {
      playSound("select", { emphasis: "subtle" });
      this.props.command(item);
    }
  }

  onKeyDown = (event: KeyboardEvent): boolean => {
    if (this.props.items.length === 0) return false;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.setState((state) => ({
        selectedIndex: (state.selectedIndex + 1) % this.props.items.length,
      }));
      return true;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      this.setState((state) => ({
        selectedIndex:
          (state.selectedIndex - 1 + this.props.items.length) %
          this.props.items.length,
      }));
      return true;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      this.selectItem(this.state.selectedIndex);
      return true;
    }

    return false;
  };

  render() {
    const { items } = this.props;
    const { selectedIndex } = this.state;

    return (
      <div
        dir="rtl"
        className="slash-popup max-h-[min(18rem,42dvh)] max-w-[calc(100vw-1rem)] min-w-0 overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[0_18px_48px_rgba(24,25,22,0.16)] sm:max-h-80 sm:max-w-[520px] sm:min-w-[280px] sm:p-1.5"
        style={{ fontFamily: "var(--verse-font)" }}
      >
        {items.length === 0 ? (
          <span className="block px-3 py-6 text-center text-[var(--muted)] text-sm font-sans">
            لا يوجد نتائج
          </span>
        ) : (
          items.map(({ item, highlightRanges }, index) => (
            <button
              type="button"
              key={`${item.surah}-${item.aya}-${index}`}
              onMouseEnter={() => this.setState({ selectedIndex: index })}
              onClick={() => this.selectItem(index)}
              className={`block w-full cursor-pointer rounded-lg px-2.5 py-2 text-right transition-colors duration-150 sm:px-3 sm:py-2.5 ${
                index === selectedIndex
                  ? "bg-[var(--surface-2)]"
                  : "hover:bg-[var(--surface-2)]/60"
              }`}
              style={{ direction: "rtl" }}
            >
              <span
                className="block mb-1 text-[11px] font-medium text-[var(--accent)] font-sans"
                dir="rtl"
              >
                {item.surah} • {item.aya}
              </span>
              <span
                className="block text-[16px] leading-[1.65] text-[var(--ink)] sm:text-[19px] sm:leading-[1.7]"
                dir="rtl"
              >
                <Highlight
                  text={item.textTashkeel}
                  ranges={highlightRanges}
                  style={{
                    backgroundColor: "var(--verse-bg-active)",
                    color: "var(--ink)",
                    borderRadius: "4px",
                    padding: "0 2px",
                  }}
                />
              </span>
            </button>
          ))
        )}
      </div>
    );
  }
}

type SlashSuggestion = Omit<SuggestionOptions<SlashItem, SlashItem>, "editor">;

const slashSuggestion: SlashSuggestion = {
  char: "/",
  allowSpaces: false,
  startOfLine: false,
  floatingUi: {
    middleware: [shift({ padding: 8, crossAxis: true })],
  },
  allow: ({ editor }) => !editor.isActive("codeBlock"),
  items: ({ query }) => searchQuran(query),
  command: ({ editor, range, props }) => {
    const { item } = props;
    const previousStoredMarks =
      editor.state.storedMarks ?? editor.state.selection.$from.marks();
    const currentTextStyle = editor.getAttributes("textStyle") as {
      fontSize?: string;
    };

    const marks: NonNullable<JSONContent["marks"]> = previousStoredMarks
      .filter(
        (mark) => mark.type.name !== "textStyle" && mark.type.name !== "verse"
      )
      .map((mark) => ({ type: mark.type.name, attrs: mark.attrs }));

    marks.push({
      type: "verse",
      attrs: { surah: item.surah, ayah: item.aya },
    });

    if (currentTextStyle.fontSize) {
      marks.push({
        type: "textStyle",
        attrs: { fontSize: currentTextStyle.fontSize },
      });
    }

    editor
      .chain()
      .focus()
      .deleteRange(range)
      .insertContent({
        type: "text",
        text: ` ﴿${item.textTashkeel}﴾ [${item.surah} ${item.aya}] `,
        marks,
      })
      .run();

    // Restore typing marks so text typed after the verse doesn't inherit the verse styling.
    const tr = editor.state.tr.setStoredMarks(previousStoredMarks);
    editor.view.dispatch(tr);
  },
  render: () => {
    let component: ReactRenderer<SlashCommandList, SlashListProps> | null =
      null;
    let unmount: (() => void) | null = null;

    return {
      onStart: (props: SuggestionProps<SlashItem, SlashItem>) => {
        playSound("open", { emphasis: "subtle" });
        component = new ReactRenderer<SlashCommandList, SlashListProps>(
          SlashCommandList,
          {
            props,
            editor: props.editor,
            className: "z-[100]",
          }
        );
        unmount = props.mount(component.element);
      },
      onUpdate: (props: SuggestionProps<SlashItem, SlashItem>) => {
        component?.updateProps(props);
      },
      onKeyDown: (props) => {
        if (props.event.key === "Escape") {
          return false;
        }
        return component?.ref?.onKeyDown(props.event) ?? false;
      },
      onExit: () => {
        unmount?.();
        component?.destroy();
        component = null;
        unmount = null;
      },
    };
  },
};

export const SlashCommand = Extension.create<{
  suggestion: SlashSuggestion;
}>({
  name: "slashCommand",

  addOptions() {
    return {
      suggestion: slashSuggestion,
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
      }),
    ];
  },
});
