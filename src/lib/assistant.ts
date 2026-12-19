import { z } from "zod";

export const PRESENT_VERSES_TOOL = "present_verses";

// Current Gemini Flash-Lite model per official Gemini API docs (Dec 2026):
// gemini-3.5-flash-lite: $0.30 input / $2.50 output per 1M tokens.
// Gemini 2.x is retired from the default selection; legacy clients are mapped here.
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const GEMINI_MODEL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const LEGACY_GEMINI_2_PATTERN = /^gemini-2(?:\.|-|$)/i;

export function normalizeGeminiModel(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!GEMINI_MODEL_ID_PATTERN.test(value)) return DEFAULT_GEMINI_MODEL;
  if (LEGACY_GEMINI_2_PATTERN.test(value)) return DEFAULT_GEMINI_MODEL;
  return value;
}

export interface GeminiModelPricing {
  input: number;
  output: number;
}

export const GEMINI_MODEL_PRICING: Record<string, GeminiModelPricing> = {
  "gemini-2.5-flash-lite": { input: 0.1, output: 0.4 },
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gemini-3-flash-preview": { input: 0.5, output: 3 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75 },
  "gemini-3.6-flash": { input: 0.75, output: 3.75 },
  "gemini-3.1-pro-preview": { input: 2, output: 12 },
  "gemini-3.1-pro-preview-customtools": { input: 2, output: 12 },
  "gemini-omni-1.2-flash": { input: 1.5, output: 9 },
  "gemini-helium": { input: 1.5, output: 7.5 },
  "gemini-4-hydrogen": { input: 1.5, output: 7.5 },
  "gemini-4-neon": { input: 3, output: 15 },
  "gemini-4-carbon": { input: 4, output: 20 },
};

export interface GeminiModelInfo {
  id: string;
  displayName: string;
  inputPrice?: number;
  outputPrice?: number;
}

export function pickCheapestGeminiModel(
  models: GeminiModelInfo[]
): GeminiModelInfo | null {
  if (models.length === 0) return null;
  const preferred = models.find(
    (model) => model.id === DEFAULT_GEMINI_MODEL
  );
  if (preferred) return preferred;
  const priced = models.filter(
    (model) =>
      typeof model.inputPrice === "number" &&
      typeof model.outputPrice === "number"
  );
  if (priced.length > 0) {
    return [...priced].sort(
      (a, b) =>
        (a.inputPrice ?? Infinity) - (b.inputPrice ?? Infinity) ||
        (a.outputPrice ?? Infinity) - (b.outputPrice ?? Infinity) ||
        a.id.localeCompare(b.id)
    )[0];
  }
  return (
    models.find((model) => model.id === DEFAULT_GEMINI_MODEL) ?? models[0]
  );
}

export const ALLOWED_MCP_TOOL_NAMES = [
  "fetch_grounding_rules",
  "search_quran",
  "search_translation",
  "search_tafsir",
  "fetch_quran",
  "fetch_translation",
  "fetch_tafsir",
  "list_editions",
  "fetch_quran_metadata",
] as const;

export const presentVersesInputSchema = z.object({
  intro: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .describe(
      "جملة أو جملتان قصيرتان فقط بالعربية، بدون اقتباس نص الآيات أو تفسيرها."
    ),
  verses: z
    .array(
      z.object({
        surah: z.number().int().min(1).max(114),
        ayah: z.number().int().min(1).max(300),
      })
    )
    .max(6)
    .describe("من 0 إلى 6 آيات فقط، بأرقام السورة والآية."),
});

export type PresentVersesInput = z.infer<typeof presentVersesInputSchema>;

export function safeParsePresentVerses(
  input: unknown
): PresentVersesInput | null {
  const result = presentVersesInputSchema.safeParse(input);
  return result.success ? result.data : null;
}
