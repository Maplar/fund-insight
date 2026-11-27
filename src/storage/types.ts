import type {
  ColumnTemplate,
  DashboardLayout,
  ImportBatch,
  Portfolio,
  PortfolioSource,
  RhythmRecord,
  SnapshotRecord,
} from "@/src/domain/types";

export interface BackupFile {
  version: 2;
  exportedAt: string;
  portfolios: Partial<Record<PortfolioSource, Portfolio | null>>;
  batches: ImportBatch[];
  layouts: DashboardLayout[];
  rhythms?: RhythmRecord[];
  columnTemplates?: ColumnTemplate[];
}

export interface PortfolioRepository {
  getPortfolio(source: PortfolioSource): Promise<Portfolio | null>;
  savePortfolio(portfolio: Portfolio): Promise<void>;
  saveFundBook(source: PortfolioSource, book: Portfolio["funds"][number]): Promise<Portfolio>;
  listBatches(source?: PortfolioSource): Promise<ImportBatch[]>;
  saveBatch(batch: ImportBatch): Promise<void>;
  saveSnapshot(record: SnapshotRecord): Promise<void>;
  getSnapshot(id: string): Promise<SnapshotRecord | null>;
  pruneSnapshots(keepIds: string[]): Promise<void>;
  loadLayout(source: PortfolioSource): Promise<DashboardLayout | null>;
  saveLayout(layout: DashboardLayout): Promise<void>;
  loadRhythms(): Promise<RhythmRecord[]>;
  saveRhythms(records: RhythmRecord[]): Promise<void>;
  loadColumnTemplates(): Promise<ColumnTemplate[]>;
  saveColumnTemplate(template: ColumnTemplate): Promise<void>;
  clearSource(source: PortfolioSource): Promise<void>;
  exportAll(): Promise<BackupFile>;
  importAll(backup: BackupFile): Promise<void>;
}
