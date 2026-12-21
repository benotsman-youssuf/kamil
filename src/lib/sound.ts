import {
  play,
  setEnabled,
  setTheme,
  setVolume,
  unlock,
  type CueName,
  type PlayOptions,
  type Theme,
} from "@anaarsonist/ruido";
import { glass, synth, wood } from "@anaarsonist/ruido/themes";

export type SoundThemeId = "wood" | "glass" | "synth";

export const DEFAULT_SOUND_THEME: SoundThemeId = "wood";

export const SOUND_THEMES: Record<
  SoundThemeId,
  { label: string; theme: Theme }
> = {
  wood: { label: "خشب", theme: wood },
  glass: { label: "زجاج", theme: glass },
  synth: { label: "سينث", theme: synth },
};

export const SOUND_THEME_OPTIONS: { value: SoundThemeId; label: string }[] = [
  { value: "wood", label: SOUND_THEMES.wood.label },
  { value: "glass", label: SOUND_THEMES.glass.label },
  { value: "synth", label: SOUND_THEMES.synth.label },
];

export function isSoundThemeId(value: unknown): value is SoundThemeId {
  return (
    value === "wood" || value === "glass" || value === "synth"
  );
}

export function getSoundTheme(id: SoundThemeId): Theme {
  return SOUND_THEMES[id].theme;
}

export function playSound(cue: CueName, options?: PlayOptions) {
  return play(cue, options);
}

export function setSoundEnabled(value: boolean) {
  setEnabled(value);
}

export function setSoundVolume(value: number) {
  setVolume(value);
}

export function setSoundTheme(id: SoundThemeId) {
  setTheme(getSoundTheme(id));
}

export function unlockSound() {
  return unlock();
}
