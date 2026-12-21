import { useEffect, type ReactNode } from "react";
import { useBind } from "@anaarsonist/ruido/react";
import { useSettings } from "@/lib/settings";
import {
  setSoundEnabled,
  setSoundTheme,
  setSoundVolume,
} from "@/lib/sound";

export function SoundProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();

  useBind();

  useEffect(() => {
    setSoundTheme(settings.soundTheme);
    setSoundEnabled(settings.soundEnabled);
    setSoundVolume(settings.soundVolume);
  }, [settings.soundTheme, settings.soundEnabled, settings.soundVolume]);

  return <>{children}</>;
}
