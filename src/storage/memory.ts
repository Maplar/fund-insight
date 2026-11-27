import type {
  ColumnTemplate,
  DashboardLayout,
  ImportBatch,
  Portfolio,
  PortfolioSource,
  RhythmRecord,
  SnapshotRecord,
} from "@/src/domain/types";
import type { BackupFile, PortfolioRepository } from "./types";

export function createMemoryRepository(initial?: Partial<Record<PortfolioSource, Portfolio>>): PortfolioRepository {
  const portfolios = new Map<PortfolioSource, Portfolio>(
    Object.entries(initial ?? {}).map(([source, portfolio]) => [
      source as PortfolioSource,
      structuredClone(portfolio as Portfolio),
    ]),
  );
  const batches = new Map<string, ImportBatch>();
  const snapshots = new Map<string, SnapshotRecord>();
  const layouts = new Map<PortfolioSource, DashboardLayout>();
  const rhythms = new Map<string, RhythmRecord>();
  const columnTemplates = new Map<string, ColumnTemplate>();

  return {
    async getPortfolio(source) {
      const portfolio = portfolios.get(source);
      return portfolio ? structuredClone(portfolio) : null;
    },
    async savePortfolio(portfolio) {
      portfolios.set(portfolio.source, structuredClone(portfolio));
    },
    async saveFundBook(source, book) {
      const portfolio = portfolios.get(source);
      if (!portfolio) throw new Error(`portfolio ${source} not found`);
      const index = portfolio.funds.findIndex((item) => item.code === book.code);
      if (index >= 0) portfolio.funds[index] = structuredClone(book);
      else portfolio.funds.push(structuredClone(book));
      portfolios.set(source, structuredClone(portfolio));
      return structuredClone(portfolio);
    },
    async listBatches(source) {
      return [...batches.values()]
        .filter((batch) => !source || batch.source === source)
        .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
        .map((batch) => structuredClone(batch));
    },
    async saveBatch(batch) {
      batches.set(batch.id, structuredClone(batch));
    },
    async saveSnapshot(record) {
      snapshots.set(record.id, structuredClone(record));
    },
    async getSnapshot(id) {
      const record = snapshots.get(id);
      return record ? structuredClone(record) : null;
    },
    async pruneSnapshots(keepIds) {
      const keep = new Set(keepIds);
      for (const id of snapshots.keys()) {
        if (!keep.has(id)) snapshots.delete(id);
      }
    },
    async loadLayout(source) {
      const layout = layouts.get(source);
      return layout ? structuredClone(layout) : null;
    },
    async saveLayout(layout) {
      layouts.set(layout.source, structuredClone(layout));
    },
    async loadRhythms() {
      return [...rhythms.values()]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((record) => structuredClone(record));
    },
    async saveRhythms(records) {
      for (const record of records) rhythms.set(record.key, structuredClone(record));
    },
    async loadColumnTemplates() {
      return [...columnTemplates.values()].map((template) => structuredClone(template));
    },
    async saveColumnTemplate(template) {
      columnTemplates.set(template.id, structuredClone(template));
    },
    async clearSource(source) {
      portfolios.delete(source);
      for (const [id, batch] of batches) {
        if (batch.source !== source) continue;
        snapshots.delete(batch.rollbackSnapshotId);
        batches.delete(id);
      }
      layouts.delete(source);
    },
    async exportAll() {
      return {
        version: 2,
        exportedAt: new Date().toISOString(),
        portfolios: Object.fromEntries(
          [...portfolios.entries()].map(([source, portfolio]) => [source, structuredClone(portfolio)]),
        ),
        batches: [...batches.values()].map((batch) => structuredClone(batch)),
        layouts: [...layouts.values()].map((layout) => structuredClone(layout)),
        rhythms: [...rhythms.values()].map((record) => structuredClone(record)),
        columnTemplates: [...columnTemplates.values()].map((template) => structuredClone(template)),
      };
    },
    async importAll(backup) {
      for (const [source, portfolio] of Object.entries(backup.portfolios)) {
        if (portfolio) portfolios.set(source as PortfolioSource, structuredClone(portfolio));
      }
      for (const batch of backup.batches) batches.set(batch.id, structuredClone(batch));
      for (const layout of backup.layouts) layouts.set(layout.source, structuredClone(layout));
      for (const record of backup.rhythms ?? []) rhythms.set(record.key, structuredClone(record));
      for (const template of backup.columnTemplates ?? []) columnTemplates.set(template.id, structuredClone(template));
    },
  };
}
