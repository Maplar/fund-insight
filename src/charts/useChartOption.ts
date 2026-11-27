import { useMemo, type DependencyList } from "react";
import { useThemeStore } from "@/src/state/themeStore";

export function useChartOption<T>(factory: () => T, dependencies: DependencyList): T {
  const theme = useThemeStore((state) => state.resolved);
  return useMemo(factory, [...dependencies, theme]);
}
