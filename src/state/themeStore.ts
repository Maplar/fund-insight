import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark";
export type ThemePreference = ThemeMode | "system";

export function systemMode(): ThemeMode {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}

interface ThemeState {
  preference: ThemePreference;
  resolved: ThemeMode;
  setPreference: (preference: ThemePreference) => void;
  setResolved: (mode: ThemeMode) => void;
  syncSystem: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      preference: "system",
      resolved: systemMode(),
      setPreference: (preference) => {
        const resolved = preference === "system" ? systemMode() : preference;
        applyTheme(resolved);
        set({ preference, resolved });
      },
      setResolved: (resolved) => {
        applyTheme(resolved);
        set({ resolved });
      },
      syncSystem: () => {
        if (get().preference !== "system") return;
        const resolved = systemMode();
        applyTheme(resolved);
        set({ resolved });
      },
    }),
    { name: "fund-insight-theme", partialize: (state) => ({ preference: state.preference }) },
  ),
);

if (typeof window !== "undefined") {
  const preference = useThemeStore.getState().preference;
  const resolved = preference === "system" ? systemMode() : preference;
  applyTheme(resolved);
  useThemeStore.setState({ resolved });
}
