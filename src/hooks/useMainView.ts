import { useCallback, useState } from "react";

export type MainView = "discipline" | "dashboard";

const PREFS_KEY = "fund-insight-ui";

function readMainView(): MainView {
  try {
    const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as { mainView?: string };
    return prefs.mainView === "dashboard" ? "dashboard" : "discipline";
  } catch {
    return "discipline";
  }
}

export function useMainView() {
  const [mainView, setState] = useState<MainView>(readMainView);
  const setMainView = useCallback((next: MainView) => {
    setState(next);
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Record<string, unknown>;
      localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, mainView: next }));
    } catch {
      // A blocked localStorage should not prevent view switching.
    }
  }, []);
  return { mainView, setMainView };
}
