export const LOCAL_ACCOUNT_NAME = "يوسف";
export const MAX_ACCOUNT_NAME_LENGTH = 40;

export function normalizeAccountName(raw: unknown): string {
  if (typeof raw !== "string") return LOCAL_ACCOUNT_NAME;
  const value = raw.replace(/\s+/g, " ").trim().slice(0, MAX_ACCOUNT_NAME_LENGTH);
  return value || LOCAL_ACCOUNT_NAME;
}

export interface PublishableNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: PublishableNode[];
  text?: string;
  [key: string]: unknown;
}

export interface PublishableDoc {
  type: "doc";
  content?: PublishableNode[];
  [key: string]: unknown;
}

export interface PublishedArticle {
  name: string;
  slug: string;
  title: string;
  content: PublishableDoc;
  publishedAt: string;
}

export interface ArticleHeading {
  level: number;
  text: string;
}

function slugifySegment(value: string, fallback: string): string {
  const result = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
  return result || fallback;
}

export function slugifyTitle(title: string): string {
  return slugifySegment(title, "مقال");
}

export function slugifyName(name: string): string {
  return slugifySegment(name, "kamil");
}

export function buildPublicPath(name: string, slug: string): string {
  return `/p/${encodeURIComponent(name)}/${encodeURIComponent(slug)}`;
}

function nodeText(node: PublishableNode): string {
  if (node.type === "text" && typeof node.text === "string") {
    return node.text;
  }
  if (Array.isArray(node.content)) {
    return node.content.map(nodeText).join("");
  }
  return "";
}

export function extractHeadings(doc: unknown): ArticleHeading[] {
  if (!doc || typeof doc !== "object") return [];
  const content = (doc as PublishableDoc).content;
  if (!Array.isArray(content)) return [];
  const headings: ArticleHeading[] = [];
  for (const node of content) {
    if (node?.type !== "heading") continue;
    const level = Number(node.attrs?.level ?? 1);
    if (level !== 2 && level !== 3) continue;
    const text = nodeText(node).replace(/\s+/g, " ").trim();
    if (text) headings.push({ level, text });
  }
  return headings;
}

export function extractArticleText(doc: unknown): string {
  if (!doc || typeof doc !== "object") return "";
  const content = (doc as PublishableDoc).content;
  if (!Array.isArray(content)) return "";
  return content.map(nodeText).join(" ");
}

export function prepareArticleForPublish(
  doc: unknown,
  fallbackTitle: string
): { title: string; content: PublishableDoc } | null {
  if (!doc || typeof doc !== "object") return null;
  const record = doc as PublishableDoc;
  if (record.type !== "doc" || !Array.isArray(record.content)) return null;

  let nodes = [...record.content];
  let title = fallbackTitle.trim();
  const first = nodes[0];
  if (
    first &&
    first.type === "heading" &&
    Number(first.attrs?.level ?? 1) === 1
  ) {
    const headingText = nodeText(first).replace(/\s+/g, " ").trim();
    if (headingText) {
      title = headingText;
      nodes = nodes.slice(1);
    }
  }

  if (!title) title = "مقال";
  return {
    title: title.slice(0, 200),
    content: { ...record, content: nodes },
  };
}
