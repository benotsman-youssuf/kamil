import { existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { createApiHandler } from "./server/api";
import { bunDbOps } from "./server/db";

const port = Number(process.env.PORT ?? 3000);
const distDir = resolve(import.meta.dir, "dist");
const indexFile = join(distDir, "index.html");

function serveStatic(pathname: string): Response {
  let decoded = "/";
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const relative = decoded.replace(/^\/+/, "");
  let target = resolve(distDir, relative);
  if (!target.startsWith(distDir)) {
    target = indexFile;
  }

  if (existsSync(target) && statSync(target).isFile()) {
    return new Response(Bun.file(target));
  }

  if (existsSync(indexFile)) {
    return new Response(Bun.file(indexFile));
  }

  return new Response("Run `bun run build` first.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

const handleApiRequest = createApiHandler(bunDbOps);

const server = Bun.serve({
  port,
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const response = await handleApiRequest(request);
      return response ?? Response.json({ error: "not_found" }, { status: 404 });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }

    return serveStatic(url.pathname);
  },
});

console.log(`Kamil running at http://localhost:${server.port}`);
