/// <reference types="@cloudflare/workers-types" />

import { PublishError } from "../server/errors";
import {
  LOCAL_ACCOUNT_NAME,
  prepareArticleForPublish,
  slugifyName,
  slugifyTitle,
  type PublishableDoc,
  type PublishedArticle,
} from "../src/lib/publish";

const SCHEMA =
  "CREATE TABLE IF NOT EXISTS published_articles (name TEXT NOT NULL, slug TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, published_at TEXT NOT NULL, PRIMARY KEY (name, slug));";

export interface PublishedDb {
  getPublishedArticle(name: string, slug: string): Promise<PublishedArticle | null>;
  deletePublishedArticle(name: string, slug: string): Promise<boolean>;
  createPublishedArticle(payload: {
    name?: unknown;
    title?: unknown;
    content?: unknown;
  }): Promise<PublishedArticle>;
}

interface PublishedRow {
  name: string;
  slug: string;
  title: string;
  content: string;
  published_at: string;
}

function rowToArticle(row: PublishedRow): PublishedArticle {
  return {
    name: row.name,
    slug: row.slug,
    title: row.title,
    content: JSON.parse(row.content) as PublishableDoc,
    publishedAt: row.published_at,
  };
}

export function createD1DbOps(db: D1Database): PublishedDb {
  let schemaPromise: Promise<void> | null = null;
  const ensureSchema = () => {
    if (!schemaPromise) {
      schemaPromise = db.exec(SCHEMA).then(() => undefined);
    }
    return schemaPromise;
  };

  return {
    async getPublishedArticle(name, slug) {
      await ensureSchema();
      const row = (await db
        .prepare(
          "SELECT name, slug, title, content, published_at FROM published_articles WHERE name = ? AND slug = ?"
        )
        .bind(name, slug)
        .first()) as PublishedRow | null;
      if (!row) return null;
      try {
        return rowToArticle(row);
      } catch {
        return null;
      }
    },

    async deletePublishedArticle(name, slug) {
      await ensureSchema();
      const result = await db
        .prepare("DELETE FROM published_articles WHERE name = ? AND slug = ?")
        .bind(name, slug)
        .run();
      return Boolean(result.meta?.changes && result.meta.changes > 0);
    },

    async createPublishedArticle(payload) {
      await ensureSchema();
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

      let slug = baseSlug;
      let suffix = 2;
      while (true) {
        const existing = await db
          .prepare(
            "SELECT 1 FROM published_articles WHERE name = ? AND slug = ?"
          )
          .bind(name, slug)
          .first();
        if (!existing) break;
        slug = `${baseSlug}-${suffix}`;
        suffix += 1;
      }

      await db
        .prepare(
          "INSERT INTO published_articles (name, slug, title, content, published_at) VALUES (?, ?, ?, ?, ?)"
        )
        .bind(name, slug, prepared.title, contentJson, now)
        .run();

      return {
        name,
        slug,
        title: prepared.title,
        content: prepared.content,
        publishedAt: now,
      };
    },
  };
}
