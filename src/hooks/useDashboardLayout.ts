import { useCallback, useEffect, useState } from "react";
import { useAppData } from "@/src/app/AppDataProvider";
import type { DashboardLayout, DashboardWidgetType, PortfolioSource } from "@/src/domain/types";
import {
  addWidget,
  applyGridLayout,
  compactDense,
  createDefaultLayout,
  removeWidget,
  resetLayout,
  LAYOUT_VERSION,
} from "@/src/components/portfolio/layout";

export function useDashboardLayout(source: PortfolioSource) {
  const { loadLayout, saveLayout } = useAppData();
  const [layout, setLayout] = useState<DashboardLayout>(() => createDefaultLayout(source));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    loadLayout()
      .then((saved) => {
        if (cancelled) return;
        if (!saved) {
          setLayout(createDefaultLayout(source));
        } else if (saved.version === LAYOUT_VERSION) {
          setLayout(saved);
        } else {
          setLayout({ ...saved, version: LAYOUT_VERSION, items: compactDense(saved.items) });
        }
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setLayout(createDefaultLayout(source));
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  useEffect(() => {
    if (!loaded || layout.source !== source) return;
    const timer = window.setTimeout(() => {
      void saveLayout(layout);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [layout, loaded, source, saveLayout]);

  const add = useCallback((type: DashboardWidgetType, size: { w: number; h: number }) => {
    setLayout((current) => addWidget(current, type, size));
  }, []);

  const remove = useCallback((id: string) => {
    setLayout((current) => removeWidget(current, id));
  }, []);

  const reset = useCallback(() => {
    setLayout((current) => resetLayout(current));
  }, []);

  const toggleLock = useCallback(() => {
    setLayout((current) => ({ ...current, locked: !current.locked }));
  }, []);

  const applyGrid = useCallback(
    (next: { i: string; x: number; y: number; w: number; h: number }[]) => {
      setLayout((current) => applyGridLayout(current, next));
    },
    [],
  );

  return { layout, loaded, add, remove, reset, toggleLock, applyGrid };
}
