import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  LOCAL_ACCOUNT_NAME,
  prepareArticleForPublish,
  slugifyName,
  slugifyTitle,
  type PublishableDoc,
} from "../src/lib/publish";

export interface PublishedArticle {
  name: string;
  slug: string;
  title: string;
  content: PublishableDoc;
  publishedAt: string;
}

interface PublishedRow {
  name: string;
  slug: string;
  title: string;
  content: string;
  published_at: string;
}

export class PublishError extends Error {
  status: number;
  code: string;

  constructor(code: string, status = 400) {
    super(code);
    this.name = "PublishError";
    this.status = status;
    this.code = code;
  }
}

const dbPath =
  process.env.KAMIL_DB_PATH ??
  join(import.meta.dir, "..", "data", "kamil.sqlite");

mkdirSync(dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS published_articles (
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    published_at TEXT NOT NULL,
    PRIMARY KEY (name, slug)
  );
`);

const findBySlug = db.query(
  "SELECT name, slug, title, content, published_at FROM published_articles WHERE name = ? AND slug = ?"
);
const insertArticle = db.query(
  "INSERT INTO published_articles (name, slug, title, content, published_at) VALUES (?, ?, ?, ?, ?)"
);
const deleteBySlug = db.query(
  "DELETE FROM published_articles WHERE name = ? AND slug = ?"
);

function rowToArticle(row: PublishedRow): PublishedArticle {
  return {
    name: row.name,
    slug: row.slug,
    title: row.title,
    content: JSON.parse(row.content) as PublishableDoc,
    publishedAt: row.published_at,
  };
}

export function getPublishedArticle(
  name: string,
  slug: string
): PublishedArticle | null {
  const row = findBySlug.get(name, slug) as PublishedRow | null;
  if (!row) return null;
  try {
    return rowToArticle(row);
  } catch {
    return null;
  }
}

export function deletePublishedArticle(name: string, slug: string): boolean {
  const result = deleteBySlug.run(name, slug) as { changes?: number };
  return Boolean(result.changes && result.changes > 0);
}

export function createPublishedArticle(payload: {
  name?: unknown;
  title?: unknown;
  content?: unknown;
}): PublishedArticle {
  const nameInput =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : LOCAL_ACCOUNT_NAME;
  const name = slugifyName(nameInput);

  const fallbackTitle =
    typeof payload.title === "string" ? payload.title.trim() : "";
  const prepared = prepareArticleForPublish(payload.content, fallbackTitle);
  if (!prepared) {
    throw new PublishError("invalid_content", 400);
  }

  const contentJson = JSON.stringify(prepared.content);
  if (contentJson.length > 1_000_000) {
    throw new PublishError("content_too_large", 413);
  }

  const baseSlug = slugifyTitle(prepared.title);
  const now = new Date().toISOString();

  const create = db.transaction(() => {
    let slug = baseSlug;
    let suffix = 2;
    while (findBySlug.get(name, slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    insertArticle.run(name, slug, prepared.title, contentJson, now);
    return {
      name,
      slug,
      title: prepared.title,
      content: prepared.content,
      publishedAt: now,
    };
  });

  return create();
}
