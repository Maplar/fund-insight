import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { demoPortfolio, realPortfolio } from "@/src/data";
import { isDemoSource, ledgerSourceFromPath } from "@/src/app/ledgerRoutes";
import { migratePortfolioDates } from "@/src/domain/dateTruth";
import { expandPortfolioSlices, realFundCode } from "@/src/domain/platformSplit";
import { migratePlansToRhythms } from "@/src/domain/rhythm";
import type { ColumnTemplate, DashboardLayout, DateBasis, Platform, PlatformKind, Portfolio, PortfolioSource, RhythmRecord } from "@/src/domain/types";
import type { ImportCommitPlan, ImportCommitResult, MutationOptions } from "@/src/services/types";
import { buildPortfolioAnalytics, type PortfolioAnalytics } from "@/src/services/analytics";
import { getDemoSnapshot } from "@/src/services/demoSnapshotService";
import { buildManualEntryPlan, type ManualEntryInput } from "@/src/services/manualEntryService";
import { createPortfolioService, type PortfolioService } from "@/src/services/portfolioService";
import { createIdbRepository } from "@/src/storage/idb";
import { createMemoryRepository } from "@/src/storage/memory";
import { migrateToUserLedger } from "@/src/storage/migration";
import { ensureSeeded } from "@/src/storage/seed";
import type { BackupFile, PortfolioRepository } from "@/src/storage/types";
import { downloadText } from "@/src/lib/download";

const PREFS_KEY = "fund-insight-ui";

type Prefs = { dateBasis: DateBasis; basisMode?: "auto" | "manual" };

function readPrefs(): Prefs & { explicit: boolean } {
  const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const paramBasis = params.get("basis");
  let stored: Partial<Prefs> = {};
  try {
    stored = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<Prefs>;
  } catch {
    stored = {};
  }
  const explicit = Boolean(paramBasis) || stored.basisMode === "manual";
  const dateBasis: DateBasis =
    paramBasis === "confirm" ? "confirm" : paramBasis === "trade" ? "trade" : stored.dateBasis === "confirm" ? "confirm" : "trade";
  return { dateBasis, explicit };
}

function writePrefs(prefs: Prefs): void {
  let existing: Record<string, unknown> = {};
  try {
    existing = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Record<string, unknown>;
  } catch {
    existing = {};
  }
  localStorage.setItem(PREFS_KEY, JSON.stringify({ ...existing, ...prefs, basisMode: "manual" }));
  const url = new URL(window.location.href);
  if (prefs.dateBasis === "trade") url.searchParams.delete("basis");
  else url.searchParams.set("basis", prefs.dateBasis);
  window.history.replaceState(window.history.state, "", url.toString());
}

export interface AppDataValue {
  source: PortfolioSource;
  readOnly: boolean;
  dateBasis: DateBasis;
  portfolio: Portfolio | null;
  displayPortfolio: Portfolio | null;
  analytics: PortfolioAnalytics | null;
  rhythms: RhythmRecord[];
  loading: boolean;
  ready: boolean;
  error: string | null;
  service: PortfolioService;
  setSource: (source: PortfolioSource) => void;
  setDateBasis: (basis: DateBasis) => void;
  reload: () => Promise<void>;
  mutate: (operation: (service: PortfolioService) => Promise<Portfolio | null>) => Promise<Portfolio | null>;
  commitImport: (plan: ImportCommitPlan) => Promise<ImportCommitResult>;
  rollbackBatch: (batchId: string) => Promise<Portfolio>;
  resetSource: () => Promise<void>;
  updateTransaction: (
    fundCode: string,
    transactionId: string,
    patch: Parameters<PortfolioService["updateTransaction"]>[3],
    options?: MutationOptions,
  ) => Promise<Portfolio>;
  addFund: (master: Parameters<PortfolioService["addFund"]>[1]) => Promise<Portfolio>;
  addValuation: (
    fundCode: string,
    valuation: Parameters<PortfolioService["addValuation"]>[2],
  ) => Promise<Portfolio>;
  updatePlan: (fundCode: string, plan: Parameters<PortfolioService["updatePlan"]>[2]) => Promise<Portfolio>;
  updateFund: (code: string, patch: Parameters<PortfolioService["updateFund"]>[2]) => Promise<Portfolio>;
  setFundStatus: (code: string, status: Parameters<PortfolioService["setFundStatus"]>[2]) => Promise<Portfolio>;
  setPlatformKind: (platform: Platform, kind: PlatformKind | null) => Promise<Portfolio>;
  saveManualEntry: (entry: ManualEntryInput) => Promise<Portfolio>;
  listBatches: () => ReturnType<PortfolioService["listBatches"]>;
  loadLayout: () => Promise<DashboardLayout | null>;
  saveLayout: (layout: DashboardLayout) => Promise<void>;
  saveRhythm: (record: RhythmRecord) => Promise<void>;
  loadColumnTemplates: () => Promise<ColumnTemplate[]>;
  saveColumnTemplate: (template: ColumnTemplate) => Promise<void>;
  exportBackup: () => Promise<void>;
  importBackup: (backup: BackupFile) => Promise<void>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

const AppDataContext = createContext<AppDataValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const initialPrefs = useRef(readPrefs());
  const initialSource = useRef(
    ledgerSourceFromPath(typeof window === "undefined" ? "/" : window.location.pathname),
  );
  const [source, setSourceState] = useState<PortfolioSource>(initialSource.current);
  const [dateBasis, setDateBasisState] = useState<DateBasis>(initialPrefs.current.dateBasis);
  const [basisExplicit, setBasisExplicit] = useState(initialPrefs.current.explicit);
  const [repository, setRepository] = useState<PortfolioRepository | null>(null);
  const [service, setService] = useState<PortfolioService | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [rhythms, setRhythms] = useState<RhythmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [backupRevision, setBackupRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let repo: PortfolioRepository = createIdbRepository();
      try {
        await ensureSeeded(repo);
      } catch {
        repo = createMemoryRepository({ real: realPortfolio, demo: demoPortfolio });
        setError("浏览器本地数据库不可用，本次修改只保存在当前标签页。");
      }
      try {
        await migrateToUserLedger(repo);
      } catch {
        setError("用户大账本迁移失败；旧数据仍保留在浏览器中。");
      }
      if (cancelled) return;
      setRepository(repo);
      setService(createPortfolioService(repo));
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!repository) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      if (isDemoSource(source)) {
        const snapshot = getDemoSnapshot(source === "real" ? "demo-real" : "demo-sim");
        if (cancelled) return;
        setPortfolio(snapshot?.bigLedger ?? null);
        setRhythms([]);
        setError(null);
        return;
      }
      const stored = (await repository.getPortfolio("user")) ?? (await migrateToUserLedger(repository));
      const next = migratePortfolioDates(stored);
      let nextRhythms: RhythmRecord[] = [];
      try {
        const existing = await repository.loadRhythms();
        nextRhythms = migratePlansToRhythms(next, existing);
        if (nextRhythms !== existing) await repository.saveRhythms(nextRhythms);
      } catch {
        // Rhythm migration is non-fatal for the ledger.
      }
      if (cancelled) return;
      setPortfolio(next);
      setRhythms(nextRhythms);
      setError(null);
    })()
      .catch((cause: unknown) => {
        if (cancelled) return;
        setPortfolio(null);
        setError(cause instanceof Error ? cause.message : "读取本地账本失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repository, source, reloadToken]);

  useEffect(() => {
    if (basisExplicit) writePrefs({ dateBasis });
  }, [dateBasis, basisExplicit]);

  const reload = useCallback(async () => {
    setReloadToken((value) => value + 1);
  }, []);

  const setSource = useCallback((next: PortfolioSource) => {
    setSourceState(next);
  }, []);

  const setDateBasis = useCallback((next: DateBasis) => {
    setBasisExplicit(true);
    setDateBasisState(next);
  }, []);

  const mutate = useCallback(
    async (operation: (portfolioService: PortfolioService) => Promise<Portfolio | null>) => {
      if (!service) return null;
      const next = await operation(service);
      if (next) setPortfolio(next);
      return next;
    },
    [service],
  );

  const displayPortfolio = useMemo(
    () => (source === "user" && portfolio ? expandPortfolioSlices(portfolio) : portfolio),
    [portfolio, source],
  );

  const analytics = useMemo(
    () => (displayPortfolio ? buildPortfolioAnalytics(displayPortfolio, dateBasis) : null),
    [displayPortfolio, dateBasis],
  );

  useEffect(() => {
    if (!analytics || basisExplicit) return;
    if (analytics.comparison.primaryBasis !== dateBasis) {
      setDateBasisState(analytics.comparison.primaryBasis);
    }
  }, [analytics, basisExplicit, dateBasis]);

  const readOnly = isDemoSource(source);

  const saveRhythm = useCallback(async (record: RhythmRecord) => {
    if (!repository || isDemoSource(source)) return;
    await repository.saveRhythms([record]);
    setRhythms((current) =>
      [...current.filter((item) => item.key !== record.key), record].sort((a, b) => a.key.localeCompare(b.key)),
    );
  }, [repository, source]);

  const value = useMemo<AppDataValue | null>(() => {
    if (!service || !repository) return null;
    const demoSnapshot = readOnly
      ? getDemoSnapshot(source === "real" ? "demo-real" : "demo-sim")
      : null;
    const guardReadOnly = () => {
      if (readOnly) throw new Error("比赛演示是只读快照；请回到明账后录入");
    };
    return {
      source,
      readOnly,
      dateBasis,
      portfolio,
      displayPortfolio,
      analytics,
      rhythms,
      loading,
      ready,
      error,
      service,
      setSource,
      setDateBasis,
      reload,
      mutate,
      commitImport: async (plan) => {
        guardReadOnly();
        const { portfolio: next, result } = await service.commitImport("user", plan);
        setPortfolio(next);
        return result;
      },
      rollbackBatch: async (batchId) => {
        guardReadOnly();
        const next = await service.rollbackBatch("user", batchId);
        setPortfolio(next);
        return next;
      },
      resetSource: async () => {
        guardReadOnly();
        const next = await service.resetSource("user");
        setPortfolio(next);
      },
      updateTransaction: async (fundCode, transactionId, patch, options) => {
        guardReadOnly();
        const next = await service.updateTransaction("user", realFundCode(fundCode), transactionId, patch, options);
        setPortfolio(next);
        return next;
      },
      addFund: async (master) => {
        guardReadOnly();
        const next = await service.addFund("user", master);
        setPortfolio(next);
        return next;
      },
      addValuation: async (fundCode, valuation) => {
        guardReadOnly();
        const next = await service.addValuation("user", realFundCode(fundCode), valuation);
        setPortfolio(next);
        return next;
      },
      updatePlan: async (fundCode, plan) => {
        guardReadOnly();
        const next = await service.updatePlan("user", realFundCode(fundCode), plan);
        setPortfolio(next);
        return next;
      },
      updateFund: async (code, patch) => {
        guardReadOnly();
        const next = await service.updateFund("user", realFundCode(code), patch);
        setPortfolio(next);
        return next;
      },
      setFundStatus: async (code, status) => {
        guardReadOnly();
        const next = await service.setFundStatus("user", realFundCode(code), status);
        setPortfolio(next);
        return next;
      },
      setPlatformKind: async (platform, kind) => {
        guardReadOnly();
        const next = await service.setPlatformKind("user", platform, kind);
        setPortfolio(next);
        return next;
      },
      saveManualEntry: async (entry) => {
        guardReadOnly();
        const normalized = { ...entry, fundCode: realFundCode(entry.fundCode) };
        const { portfolio: next } = await service.commitImport("user", buildManualEntryPlan(normalized));
        setPortfolio(next);
        return next;
      },
      listBatches: () => (readOnly ? Promise.resolve([]) : service.listBatches("user")),
      loadLayout: async () => (readOnly ? demoSnapshot?.layout ?? null : service.loadLayout("user")),
      saveLayout: async (layout) => {
        if (readOnly) return;
        await service.saveLayout({ ...layout, source: "user" });
      },
      saveRhythm,
      loadColumnTemplates: async () => repository.loadColumnTemplates(),
      saveColumnTemplate: async (template) => {
        if (readOnly) return;
        await repository.saveColumnTemplate(template);
      },
      exportBackup: async () => {
        if (readOnly) throw new Error("比赛演示不导出用户备份");
        const backup = await service.exportBackup();
        downloadText(
          `fund-insight-backup-${new Date().toISOString().slice(0, 10)}.json`,
          `${JSON.stringify(backup, null, 2)}\n`,
          "application/json;charset=utf-8",
        );
      },
      importBackup: async (backup) => {
        guardReadOnly();
        await service.importBackup(backup);
        const current = await repository.getPortfolio("user");
        setPortfolio(current);
        setRhythms(await repository.loadRhythms());
        // Cancel consumers' pending layout saves and reload restored local state.
        setBackupRevision((revision) => revision + 1);
      },
      undo: async () => {
        if (readOnly) return;
        const next = await service.undo();
        const current = next ?? (await repository.getPortfolio("user"));
        setPortfolio(current);
      },
      redo: async () => {
        if (readOnly) return;
        const next = await service.redo();
        const current = next ?? (await repository.getPortfolio("user"));
        setPortfolio(current);
      },
    };
  }, [
    service,
    repository,
    source,
    readOnly,
    dateBasis,
    portfolio,
    analytics,
    rhythms,
    loading,
    ready,
    error,
    setSource,
    setDateBasis,
    reload,
    mutate,
    saveRhythm,
  ]);

  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper text-sm text-muted-foreground">
        正在打开本地账本…
      </div>
    );
  }
  return <AppDataContext.Provider key={backupRevision} value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataValue {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData must be used inside AppDataProvider");
  return value;
}
