import { POST as chatPost } from "../api/chat";
import { GET as geminiModelsGet } from "../api/gemini/models";
import { buildPublicPath } from "../src/lib/publish";
import type { PublishedArticle } from "../src/lib/publish";
import { PublishError } from "./errors";

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const MAX_BODY_BYTES = 1_000_000;

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export interface PublishedDb {
  getPublishedArticle(name: string, slug: string): Promise<PublishedArticle | null>;
  deletePublishedArticle(name: string, slug: string): Promise<boolean>;
  createPublishedArticle(payload: {
    name?: unknown;
    title?: unknown;
    content?: unknown;
  }): Promise<PublishedArticle>;
}

export function createApiHandler(db: PublishedDb) {
  async function handlePublish(request: Request): Promise<Response> {
    let raw: string;
    try {
      raw = await request.text();
    } catch {
      return json({ error: "invalid_body" }, 400);
    }
    if (raw.length > MAX_BODY_BYTES) {
      return json({ error: "content_too_large" }, 413);
    }

    let body: { name?: unknown; title?: unknown; content?: unknown };
    try {
      body = JSON.parse(raw) as {
        name?: unknown;
        title?: unknown;
        content?: unknown;
      };
    } catch {
      return json({ error: "invalid_json" }, 400);
    }

    try {
      const article = await db.createPublishedArticle(body);
      return json(
        {
          ...article,
          path: buildPublicPath(article.name, article.slug),
        },
        201
      );
    } catch (error) {
      if (error instanceof PublishError) {
        return json({ error: error.code }, error.status);
      }
      return json({ error: "publish_failed" }, 500);
    }
  }

  return async function handleApiRequest(
    request: Request
  ): Promise<Response | null> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    try {
      if (pathname === "/api/publish" && method === "POST") {
        return await handlePublish(request);
      }

      if (pathname === "/api/chat" && method === "POST") {
        return await chatPost(request);
      }

      if (pathname === "/api/gemini/models" && method === "GET") {
        return await geminiModelsGet(request);
      }

      if (
        pathname.startsWith("/api/published/") &&
        (method === "GET" || method === "DELETE")
      ) {
        const rest = pathname.slice("/api/published/".length);
        const parts = rest.split("/");
        if (parts.length !== 2) {
          return json({ error: "invalid_path" }, 400);
        }
        const name = decodeSegment(parts[0]);
        const slug = decodeSegment(parts[1]);

        if (method === "DELETE") {
          const deleted = await db.deletePublishedArticle(name, slug);
          return json({ deleted }, 200);
        }

        const article = await db.getPublishedArticle(name, slug);
        if (!article) {
          return json({ error: "not_found" }, 404);
        }
        return json({ ...article, path: buildPublicPath(article.name, article.slug) });
      }

      return null;
    } catch (error) {
      console.error("[worker-api] request failed", error);
      return json({ error: "server_error" }, 500);
    }
  };
}
