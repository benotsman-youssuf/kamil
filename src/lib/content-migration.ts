import type { JSONContent } from "@tiptap/core";

export const EMPTY_DOC: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

type PlateNode = {
  type?: string;
  text?: string;
  children?: PlateNode[];
  [key: string]: unknown;
};

const ALIGN_MAP: Record<string, string> = {
  start: "right",
  end: "left",
  left: "left",
  center: "center",
  right: "right",
  justify: "justify",
};

function normalizeFontSize(value: unknown): string | undefined {
  if (typeof value === "number") return `${value}px`;
  if (typeof value !== "string" || !value.trim()) return undefined;
  return /^-?\d+(\.\d+)?$/.test(value.trim()) ? `${value.trim()}px` : value;
}

function convertLeafMarks(node: PlateNode) {
  const marks: JSONContent["marks"] = [];

  if (node.bold) marks.push({ type: "bold" });
  if (node.italic) marks.push({ type: "italic" });
  if (node.underline) marks.push({ type: "underline" });
  if (node.code) marks.push({ type: "code" });
  if (node.strikethrough) marks.push({ type: "strike" });

  const attrs: Record<string, unknown> = {};
  if (typeof node.color === "string") attrs.color = node.color;
  if (typeof node.backgroundColor === "string") {
    attrs.backgroundColor = node.backgroundColor;
  }
  if (typeof node.fontFamily === "string") attrs.fontFamily = node.fontFamily;
  const fontSize = normalizeFontSize(node.fontSize);
  if (fontSize) attrs.fontSize = fontSize;

  if (Object.keys(attrs).length > 0) {
    marks.push({ type: "textStyle", attrs });
  }

  return marks;
}

function convertInline(nodes: PlateNode[] = []): JSONContent[] {
  const result: JSONContent[] = [];

  for (const node of nodes) {
    if (!node) continue;

    if (typeof node.text === "string") {
      if (node.text.length > 0) {
        const marks = convertLeafMarks(node);
        result.push({
          type: "text",
          text: node.text,
          ...(marks && marks.length > 0 ? { marks } : {}),
        });
      }
      continue;
    }

    if (node.type === "hard_break" || node.type === "br") {
      result.push({ type: "hardBreak" });
      continue;
    }

    if (node.type === "a" && typeof node.url === "string") {
      const children = convertInline(node.children);
      for (const child of children) {
        if (child.type === "text") {
          result.push({
            ...child,
            marks: [
              ...(child.marks ?? []),
              {
                type: "link",
                attrs: { href: node.url, target: node.target ?? null },
              },
            ],
          });
        } else {
          result.push(child);
        }
      }
      continue;
    }

    if (node.children) {
      result.push(...convertInline(node.children));
    }
  }

  return result;
}

function convertListItem(node: PlateNode): JSONContent | null {
  if (!node) return null;
  const children = node.children ?? [];
  const blockContent: JSONContent[] = [];
  let inlineBuffer: PlateNode[] = [];

  const flushInline = () => {
    if (inlineBuffer.length === 0) return;
    const inline = convertInline(inlineBuffer);
    blockContent.push({
      type: "paragraph",
      ...(inline.length > 0 ? { content: inline } : {}),
    });
    inlineBuffer = [];
  };

  for (const child of children) {
    const isBlock =
      child &&
      typeof child === "object" &&
      (child.children !== undefined ||
        ["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol"].includes(
          child.type ?? ""
        ));
    if (isBlock) {
      flushInline();
      blockContent.push(...convertBlock(child));
    } else {
      inlineBuffer.push(child);
    }
  }
  flushInline();

  if (blockContent.length === 0) {
    blockContent.push({ type: "paragraph" });
  }

  return { type: "listItem", content: blockContent };
}

function convertBlock(node: PlateNode): JSONContent[] {
  if (!node || typeof node !== "object") return [];

  if (typeof node.text === "string") {
    const inline = convertInline([node]);
    return [
      {
        type: "paragraph",
        ...(inline.length > 0 ? { content: inline } : {}),
      },
    ];
  }

  const type = node.type ?? "";
  const align =
    typeof node.align === "string" ? ALIGN_MAP[node.align] : undefined;

  if (type === "p" || type === "paragraph") {
    const inline = convertInline(node.children);
    return [
      {
        type: "paragraph",
        ...(align ? { attrs: { textAlign: align } } : {}),
        ...(inline.length > 0 ? { content: inline } : {}),
      },
    ];
  }

  if (/^h[1-6]$/.test(type)) {
    const level = Number(type.slice(1));
    const inline = convertInline(node.children);
    return [
      {
        type: "heading",
        attrs: { level, ...(align ? { textAlign: align } : {}) },
        ...(inline.length > 0 ? { content: inline } : {}),
      },
    ];
  }

  if (type === "heading") {
    const level = typeof node.level === "number" ? node.level : 1;
    const inline = convertInline(node.children);
    return [
      {
        type: "heading",
        attrs: { level, ...(align ? { textAlign: align } : {}) },
        ...(inline.length > 0 ? { content: inline } : {}),
      },
    ];
  }

  if (type === "blockquote") {
    const children = convertBlocks(node.children);
    return [
      {
        type: "blockquote",
        content: children.length > 0 ? children : [{ type: "paragraph" }],
      },
    ];
  }

  if (type === "ul" || type === "ol") {
    const items = (node.children ?? [])
      .map((child) => {
        if (child.type === "li") return convertListItem(child);
        return convertListItem({ type: "li", children: [child] });
      })
      .filter((item): item is JSONContent => item !== null);

    const listType = type === "ul" ? "bulletList" : "orderedList";
    const start = type === "ol" && typeof node.start === "number" ? node.start : undefined;

    return [
      {
        type: listType,
        ...(start !== undefined && start !== 1
          ? { attrs: { start } }
          : {}),
        content:
          items.length > 0
            ? items
            : [
                {
                  type: "listItem",
                  content: [{ type: "paragraph" }],
                },
              ],
      },
    ];
  }

  if (type === "li") {
    const item = convertListItem(node);
    return item ? [item] : [];
  }

  if (type === "code_block" || type === "codeBlock") {
    const text = (node.children ?? [])
      .map((child) => (typeof child.text === "string" ? child.text : ""))
      .join("");
    const language =
      typeof node.lang === "string" && node.lang.length > 0
        ? node.lang
        : typeof node.language === "string" && node.language.length > 0
          ? node.language
          : undefined;
    return [
      {
        type: "codeBlock",
        ...(language ? { attrs: { language } } : {}),
        ...(text.length > 0 ? { content: [{ type: "text", text }] } : {}),
      },
    ];
  }

  if (type === "hr" || type === "horizontalRule") {
    return [{ type: "horizontalRule" }];
  }

  if (node.children) {
    return convertBlocks(node.children);
  }

  return [];
}

function convertBlocks(nodes: PlateNode[] = []): JSONContent[] {
  const result: JSONContent[] = [];
  for (const node of nodes) {
    result.push(...convertBlock(node));
  }
  return result;
}

/**
 * Converts a Plate (Slate) document array into a Tiptap JSON document.
 */
export function plateToTiptap(nodes: PlateNode[]): JSONContent {
  const content = convertBlocks(nodes);
  return {
    type: "doc",
    content: content.length > 0 ? content : [{ type: "paragraph" }],
  };
}

const LEGACY_VERSE_PATTERN =
  /^\s*﴿([\s\S]+?)﴾\s*\[(.+?)\s+(\d+)\]\s*$/;

function isLegacyGreen(color: unknown): boolean {
  if (typeof color !== "string") return false;
  const normalized = color.trim().toLowerCase().replace(/\s+/g, "");
  return (
    normalized === "#16a34a" ||
    normalized === "rgb(22,163,74)" ||
    normalized === "#0b7a53" ||
    normalized === "rgb(11,122,83)"
  );
}

function normalizeLegacyVerses(node: JSONContent): JSONContent {
  if (node.type === "text" && typeof node.text === "string" && node.marks) {
    const match = node.text.match(LEGACY_VERSE_PATTERN);
    const hasGreen = node.marks.some(
      (mark) =>
        mark.type === "textStyle" &&
        isLegacyGreen((mark.attrs as { color?: unknown } | undefined)?.color)
    );

    if (match && hasGreen) {
      const surah = match[2].trim();
      const ayah = Number(match[3]);
      const nextMarks = node.marks
        .map((mark) => {
          if (mark.type !== "textStyle") return mark;
          const attrs = { ...(mark.attrs as Record<string, unknown>) };
          delete attrs.color;
          const hasRemaining = Object.values(attrs).some(
            (value) => value !== null && value !== undefined
          );
          return hasRemaining ? { ...mark, attrs } : null;
        })
        .filter((mark): mark is NonNullable<typeof mark> => mark !== null);

      return {
        ...node,
        marks: [...nextMarks, { type: "verse", attrs: { surah, ayah } }],
      };
    }
  }

  if (node.content) {
    return {
      ...node,
      content: node.content.map(normalizeLegacyVerses),
    };
  }

  return node;
}

/**
 * Parses content stored in IndexedDB.
 * Supports both the new Tiptap JSON format and legacy Plate node arrays.
 */
export function parseStoredContent(raw?: string | null): JSONContent {
  if (!raw || !raw.trim()) return EMPTY_DOC;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      (parsed as { type?: unknown }).type === "doc"
    ) {
      return normalizeLegacyVerses(parsed as JSONContent);
    }

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return EMPTY_DOC;
      return normalizeLegacyVerses(plateToTiptap(parsed as PlateNode[]));
    }
  } catch {
    return EMPTY_DOC;
  }

  return EMPTY_DOC;
}
