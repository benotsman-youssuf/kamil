import { useEffect, useState } from "react";
import {
  loadSurahs,
  loadUthmani,
  type SurahMeta,
  type UthmaniVerse,
} from "@/lib/quran-data";

interface LocalQuranState {
  surahs: Record<string, SurahMeta> | null;
  uthmani: Record<string, UthmaniVerse> | null;
  failed: boolean;
}

export function useLocalQuran(): LocalQuranState {
  const [state, setState] = useState<LocalQuranState>({
    surahs: null,
    uthmani: null,
    failed: false,
  });

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadSurahs(), loadUthmani()])
      .then(([surahs, uthmani]) => {
        if (!cancelled) setState({ surahs, uthmani, failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ surahs: null, uthmani: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
