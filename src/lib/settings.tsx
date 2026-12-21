import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_GEMINI_MODEL } from "@/lib/assistant";
import {
  LOCAL_ACCOUNT_NAME,
  normalizeAccountName,
} from "@/lib/publish";
import {
  DEFAULT_SOUND_THEME,
  isSoundThemeId,
  type SoundThemeId,
} from "@/lib/sound";

export type ThemeMode = "light" | "dark" | "system";
export type ToolbarMode = "fixed" | "floating";

export interface AppSettings {
  accountName: string;
  theme: ThemeMode;
  toolbarMode: ToolbarMode;
  editorFont: string;
  verseFont: string;
  verseHighlight: string;
  geminiToken: string;
  geminiModel: string;
  assistantEnabled: boolean;
  assistantWidth: number;
  soundEnabled: boolean;
  soundVolume: number;
  soundTheme: SoundThemeId;
}

export const DEFAULT_SETTINGS: AppSettings = {
  accountName: LOCAL_ACCOUNT_NAME,
  theme: "light",
  toolbarMode: "fixed",
  editorFont: "IBM Plex Sans Arabic",
  verseFont: "Amiri",
  verseHighlight: "#16A34A",
  geminiToken: "",
  geminiModel: DEFAULT_GEMINI_MODEL,
  assistantEnabled: true,
  assistantWidth: 360,
  soundEnabled: true,
  soundVolume: 0.55,
  soundTheme: DEFAULT_SOUND_THEME,
};

export const EDITOR_FONTS = [
  "IBM Plex Sans Arabic",
  "Alexandria",
  "Readex Pro",
  "Rubik",
];

export const VERSE_FONTS = [
  "Amiri",
  "Scheherazade New",
  "Noto Naskh Arabic",
  "Alexandria",
];

export const HIGHLIGHT_COLORS = [
  { name: "أزرق", value: "#2563EB" },
  { name: "كهرماني", value: "#D97706" },
  { name: "بنفسجي", value: "#7C3AED" },
  { name: "وردي", value: "#E11D48" },
  { name: "رمادي", value: "#64748B" },
  { name: "زمردي", value: "#16A34A" },
];

const STORAGE_KEY = "kamil-settings";

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.trim().replace("#", "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbaFromHex(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex) ?? { r: 22, g: 163, b: 74 };
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const merged = {
          ...DEFAULT_SETTINGS,
          ...(parsed as Partial<AppSettings>),
        };
        merged.geminiModel = DEFAULT_GEMINI_MODEL;
        merged.accountName = normalizeAccountName(merged.accountName);
        merged.soundEnabled =
          typeof merged.soundEnabled === "boolean"
            ? merged.soundEnabled
            : DEFAULT_SETTINGS.soundEnabled;
        merged.soundVolume =
          typeof merged.soundVolume === "number" &&
          Number.isFinite(merged.soundVolume)
            ? Math.min(Math.max(merged.soundVolume, 0), 1)
            : DEFAULT_SETTINGS.soundVolume;
        merged.soundTheme = isSoundThemeId(merged.soundTheme)
          ? merged.soundTheme
          : DEFAULT_SOUND_THEME;
        return merged;
      }
    }
  } catch {
    // ignore malformed settings
  }
  return DEFAULT_SETTINGS;
}

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resolvedTheme: "light" | "dark";
  toggleTheme: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [systemDark, setSystemDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const resolvedTheme: "light" | "dark" =
    settings.theme === "system"
      ? systemDark
        ? "dark"
        : "light"
      : settings.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolvedTheme === "dark");
    root.style.colorScheme = resolvedTheme;
    const dark = resolvedTheme === "dark";
    const color = settings.verseHighlight || "#16A34A";
    root.style.setProperty("--verse-color", color);
    root.style.setProperty(
      "--verse-bg",
      rgbaFromHex(color, dark ? 0.18 : 0.1)
    );
    root.style.setProperty(
      "--verse-glow",
      rgbaFromHex(color, dark ? 0.35 : 0.2)
    );
    root.style.setProperty(
      "--verse-bg-active",
      rgbaFromHex(color, dark ? 0.28 : 0.16)
    );
    root.style.setProperty(
      "--verse-glow-active",
      rgbaFromHex(color, dark ? 0.55 : 0.32)
    );
  }, [resolvedTheme, settings.verseHighlight]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty(
      "--editor-font",
      `'${settings.editorFont}', 'IBM Plex Sans Arabic', 'Alexandria', sans-serif`
    );
    root.style.setProperty(
      "--verse-font",
      `'${settings.verseFont}', 'Amiri', 'Scheherazade New', serif`
    );
    root.style.setProperty("--display-font", "'Alexandria', 'IBM Plex Sans Arabic', sans-serif");
  }, [settings.editorFont, settings.verseFont]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage failures
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: resolvedTheme === "dark" ? "light" : "dark",
    }));
  }, [resolvedTheme]);

  const value = useMemo(
    () => ({ settings, updateSettings, resolvedTheme, toggleTheme }),
    [settings, updateSettings, resolvedTheme, toggleTheme]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used inside SettingsProvider");
  }
  return ctx;
}
