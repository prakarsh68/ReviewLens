import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Theme = "dark" | "light";

/** Chart colours per theme. Series order validated for colour-vision deficiency (dataviz validator). */
const PALETTE = {
  dark: {
    pos: "#338ced", neg: "#eb6263", accent: "#fcd535", ink: "#f5f5f0", ink2: "#d6d6d0", muted: "#a3a3a8",
    subtle: "#6f6f77", grid: "#1f1f23", cursor: "rgba(255,255,255,0.04)", surface: "#111113", track: "#202024",
    models: { logreg: "#338ced", naive_bayes: "#00a888", vader: "#e76624", lstm: "#9887ef", cnn_lstm: "#e24d8b" },
  },
  light: {
    pos: "#257de0", neg: "#ec4647", accent: "#f7c600", ink: "#111111", ink2: "#2b2b2b", muted: "#5e5e59",
    subtle: "#8e8e87", grid: "#efeee8", cursor: "rgba(0,0,0,0.035)", surface: "#ffffff", track: "#ecebe5",
    models: { logreg: "#257de0", naive_bayes: "#00b894", vader: "#f47230", lstm: "#6a4ce2", cnn_lstm: "#ee7fac" },
  },
} as const;

export type Palette = (typeof PALETTE)[Theme];

const Ctx = createContext<{ theme: Theme; toggle: () => void; c: Palette }>({
  theme: "dark", toggle: () => {}, c: PALETTE.dark,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("rl-theme") as Theme) || "dark");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("rl-theme", theme);
  }, [theme]);
  const value = useMemo(() => ({ theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")), c: PALETTE[theme] }), [theme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

/** Shared axis styling for Recharts. */
export function axisProps(c: Palette) {
  return { tick: { fontSize: 11.5, fill: c.subtle }, axisLine: false, tickLine: false } as const;
}
