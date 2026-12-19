import {
  GEMINI_MODEL_PRICING,
  type GeminiModelInfo,
} from "../../src/lib/assistant";

export const config = { runtime: "edge" };

const MODELS_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000";

const EXCLUDED_MODEL_PATTERNS: RegExp[] = [
  /-tts(?:-|$)/i,
  /-image(?:-|$)/i,
  /nano-banana/i,
  /lyria/i,
  /embedding/i,
  /(^|-)aqa($|-)/i,
  /(^|-)live($|-)/i,
  /native-audio/i,
  /transcribe/i,
  /robotics/i,
  /computer-use/i,
  /antigravity/i,
  /deep-research/i,
  /genie/i,
  /decision/i,
  /veo/i,
  /imagen/i,
];

interface GoogleModel {
  name?: unknown;
  displayName?: unknown;
  supportedGenerationMethods?: unknown;
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function parseModels(payload: unknown): GeminiModelInfo[] {
  if (!payload || typeof payload !== "object") return [];
  const models = (payload as { models?: unknown }).models;
  if (!Array.isArray(models)) return [];

  const parsed: GeminiModelInfo[] = [];
  for (const item of models as GoogleModel[]) {
    if (!item || typeof item.name !== "string") continue;
    const id = item.name.replace(/^models\//, "").trim();
    if (!id.startsWith("gemini-")) continue;
    const methods = Array.isArray(item.supportedGenerationMethods)
      ? item.supportedGenerationMethods
      : [];
    if (!methods.includes("generateContent")) continue;
    if (EXCLUDED_MODEL_PATTERNS.some((pattern) => pattern.test(id))) continue;
    const displayName =
      typeof item.displayName === "string" && item.displayName.trim()
        ? item.displayName.trim()
        : id;
    const pricing = GEMINI_MODEL_PRICING[id];
    parsed.push({
      id,
      displayName,
      ...(pricing
        ? { inputPrice: pricing.input, outputPrice: pricing.output }
        : {}),
    });
  }

  parsed.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  return parsed;
}

export async function GET(request: Request): Promise<Response> {
  const apiKey = (request.headers.get("x-gemini-key") ?? "").trim();
  if (!apiKey) {
    return jsonResponse({ error: "missing_api_key" }, 401);
  }

  let upstream: Response;
  try {
    upstream = await fetch(MODELS_ENDPOINT, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
      cache: "no-store",
      signal: request.signal,
    });
  } catch {
    return jsonResponse({ error: "network_error" }, 502);
  }

  if (!upstream.ok) {
    if ([400, 401, 403].includes(upstream.status)) {
      return jsonResponse({ error: "invalid_api_key" }, 401);
    }
    if (upstream.status === 429) {
      return jsonResponse({ error: "rate_limited" }, 429);
    }
    return jsonResponse({ error: "upstream_error" }, 502);
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return jsonResponse({ error: "invalid_upstream_response" }, 502);
  }

  const models = parseModels(payload);
  if (models.length === 0) {
    return jsonResponse({ error: "no_models" }, 502);
  }

  return jsonResponse({ models }, 200);
}

export default GET;
