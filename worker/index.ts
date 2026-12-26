/// <reference types="@cloudflare/workers-types" />

import { createApiHandler } from "../server/api";
import { createD1DbOps } from "./db";

export interface Env {
  DB: D1Database;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const handleApiRequest = createApiHandler(createD1DbOps(env.DB));
      try {
        const response = await handleApiRequest(request);
        return (
          response ?? Response.json({ error: "not_found" }, { status: 404 })
        );
      } catch (error) {
        console.error("[worker] request failed", error);
        return Response.json({ error: "server_error" }, { status: 500 });
      }
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
