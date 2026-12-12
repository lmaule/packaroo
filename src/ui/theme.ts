import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "waymark-theme";

/** Light is the default (it is the chosen Sunset look); dark is an explicit choice, remembered on this computer. */
export function loadThemePref(): Theme {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(loadThemePref);
  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* private mode: keep the choice for this session only */
    }
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}
