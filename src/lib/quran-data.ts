export interface SurahMeta {
  id: number;
  name: string;
  name_simple: string;
  name_arabic: string;
  revelation_order: number;
  revelation_place: string;
  verses_count: number;
  bismillah_pre: boolean;
}

export interface UthmaniVerse {
  id: number;
  verse_key: string;
  surah: number;
  ayah: number;
  text: string;
}

type TafsirEntry =
  | {
      text?: string;
      ayah_keys?: string[];
    }
  | string;

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

let surahsPromise: Promise<Record<string, SurahMeta>> | null = null;
let uthmaniPromise: Promise<Record<string, UthmaniVerse>> | null = null;
let tafsirPromise: Promise<Record<string, TafsirEntry>> | null = null;

async function fetchJson<T>(fileName: string): Promise<T> {
  const response = await fetch(`${DATA_BASE}${fileName}`);
  if (!response.ok) {
    throw new Error(`Failed to load ${fileName}`);
  }
  return (await response.json()) as T;
}

export function loadSurahs(): Promise<Record<string, SurahMeta>> {
  if (!surahsPromise) {
    surahsPromise = fetchJson<Record<string, SurahMeta>>("surahs.json").catch(
      (error) => {
        surahsPromise = null;
        throw error;
      }
    );
  }
  return surahsPromise;
}

export function loadUthmani(): Promise<Record<string, UthmaniVerse>> {
  if (!uthmaniPromise) {
    uthmaniPromise = fetchJson<Record<string, UthmaniVerse>>(
      "uthmani.json"
    ).catch((error) => {
      uthmaniPromise = null;
      throw error;
    });
  }
  return uthmaniPromise;
}

function loadTafsir(): Promise<Record<string, TafsirEntry>> {
  if (!tafsirPromise) {
    tafsirPromise = fetchJson<Record<string, TafsirEntry>>(
      "tafsir-saadi.json"
    ).catch((error) => {
      tafsirPromise = null;
      throw error;
    });
  }
  return tafsirPromise;
}

function cleanTafsirText(rawHtml: string): string {
  try {
    const withBreaks = rawHtml
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/(p|div|li|h[1-6])>/gi, " ");
    const doc = new DOMParser().parseFromString(withBreaks, "text/html");
    doc.querySelectorAll("span").forEach((span) => {
      const text = (span.textContent ?? "").trim();
      if (/^\{\d+\}$/.test(text)) span.remove();
    });
    return (doc.body.textContent ?? "")
      .replace(/\{([^{}]+)\}/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return rawHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\{\d+\}/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
}

export async function getTafsirForVerse(
  verseKey: string
): Promise<string | null> {
  const data = await loadTafsir();
  let entry: TafsirEntry | undefined = data[verseKey];
  if (!entry) return null;

  let guard = 0;
  while (typeof entry === "string" && guard < 10) {
    guard += 1;
    entry = data[entry];
  }

  if (entry && typeof entry === "object" && typeof entry.text === "string") {
    const cleaned = cleanTafsirText(entry.text);
    return cleaned.length > 0 ? cleaned : null;
  }
  return null;
}
