import { openDB, type IDBPDatabase } from "idb";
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

const DB_NAME = "fund-insight";
const DB_VERSION = 3;

type Schema = {
  portfolios: { key: string; value: Portfolio };
  "big-ledger": { key: string; value: Portfolio };
  batches: { key: string; value: ImportBatch; indexes: { source: PortfolioSource } };
  snapshots: { key: string; value: SnapshotRecord };
  layouts: { key: string; value: DashboardLayout };
  meta: { key: string; value: { key: string; value: string } };
  rhythms: { key: string; value: RhythmRecord };
  "column-templates": { key: string; value: ColumnTemplate };
};

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

function db(): Promise<IDBPDatabase<Schema>> {
  if (!dbPromise) {
    dbPromise = openDB<Schema>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains("portfolios")) {
          database.createObjectStore("portfolios", { keyPath: "source" });
        }
        if (!database.objectStoreNames.contains("big-ledger")) {
          database.createObjectStore("big-ledger", { keyPath: "source" });
        }
        if (!database.objectStoreNames.contains("batches")) {
          const store = database.createObjectStore("batches", { keyPath: "id" });
          store.createIndex("source", "source");
        }
        if (!database.objectStoreNames.contains("snapshots")) {
          database.createObjectStore("snapshots", { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains("layouts")) {
          database.createObjectStore("layouts", { keyPath: "source" });
        }
        if (!database.objectStoreNames.contains("meta")) {
          database.createObjectStore("meta", { keyPath: "key" });
        }
        if (!database.objectStoreNames.contains("rhythms")) {
          database.createObjectStore("rhythms", { keyPath: "key" });
        }
        if (!database.objectStoreNames.contains("column-templates")) {
          database.createObjectStore("column-templates", { keyPath: "id" });
        }
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export function createIdbRepository(): PortfolioRepository {
  return {
    async getPortfolio(source) {
      const database = await db();
      if (source === "user") return (await database.get("big-ledger", "user")) ?? null;
      return (await database.get("portfolios", source)) ?? null;
    },
    async savePortfolio(portfolio) {
      const database = await db();
      if (portfolio.source === "user") {
        await database.put("big-ledger", portfolio);
        return;
      }
      await database.put("portfolios", portfolio);
    },
    async saveFundBook(source, book) {
      const database = await db();
      if (source === "user") {
        const transaction = database.transaction("big-ledger", "readwrite");
        const portfolio = await transaction.objectStore("big-ledger").get("user");
        if (!portfolio) throw new Error(`portfolio ${source} not found`);
        const index = portfolio.funds.findIndex((item) => item.code === book.code);
        if (index >= 0) portfolio.funds[index] = book;
        else portfolio.funds.push(book);
        await transaction.objectStore("big-ledger").put(portfolio);
        await transaction.done;
        return portfolio;
      }
      const transaction = database.transaction("portfolios", "readwrite");
      const portfolio = await transaction.objectStore("portfolios").get(source);
      if (!portfolio) throw new Error(`portfolio ${source} not found`);
      const index = portfolio.funds.findIndex((item) => item.code === book.code);
      if (index >= 0) portfolio.funds[index] = book;
      else portfolio.funds.push(book);
      await transaction.objectStore("portfolios").put(portfolio);
      await transaction.done;
      return portfolio;
    },
    async listBatches(source) {
      const database = await db();
      const all = source
        ? await database.getAllFromIndex("batches", "source", source)
        : await database.getAll("batches");
      return all.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
    },
    async saveBatch(batch) {
      await (await db()).put("batches", batch);
    },
    async saveSnapshot(record) {
      await (await db()).put("snapshots", record);
    },
    async getSnapshot(id) {
      return (await (await db()).get("snapshots", id)) ?? null;
    },
    async pruneSnapshots(keepIds) {
      const database = await db();
      const keep = new Set(keepIds);
      const keys = await database.getAllKeys("snapshots");
      const transaction = database.transaction("snapshots", "readwrite");
      for (const key of keys) {
        if (!keep.has(key)) await transaction.objectStore("snapshots").delete(key);
      }
      await transaction.done;
    },
    async loadLayout(source) {
      return (await (await db()).get("layouts", source)) ?? null;
    },
    async saveLayout(layout) {
      await (await db()).put("layouts", layout);
    },
    async loadRhythms() {
      const records = await (await db()).getAll("rhythms");
      return records.sort((a, b) => a.key.localeCompare(b.key));
    },
    async saveRhythms(records) {
      const database = await db();
      const transaction = database.transaction("rhythms", "readwrite");
      for (const record of records) await transaction.objectStore("rhythms").put(record);
      await transaction.done;
    },
    async loadColumnTemplates() {
      return (await (await db()).getAll("column-templates")) as ColumnTemplate[];
    },
    async saveColumnTemplate(template) {
      await (await db()).put("column-templates", template);
    },
    async clearSource(source) {
      const database = await db();
      if (source === "user") await database.delete("big-ledger", "user");
      else await database.delete("portfolios", source);
      await database.delete("layouts", source);
      const sourceBatches = await database.getAllFromIndex("batches", "source", source);
      const transaction = database.transaction(["batches", "snapshots"], "readwrite");
      for (const batch of sourceBatches) {
        await transaction.objectStore("snapshots").delete(batch.rollbackSnapshotId);
        await transaction.objectStore("batches").delete(batch.id);
      }
      await transaction.done;
    },
    async exportAll() {
      const database = await db();
      const [portfolios, userLedger, batches, layouts, rhythms, columnTemplates] = await Promise.all([
        database.getAll("portfolios"),
        database.get("big-ledger", "user"),
        database.getAll("batches"),
        database.getAll("layouts"),
        database.getAll("rhythms"),
        database.getAll("column-templates"),
      ]);
      const bySource: Partial<Record<PortfolioSource, Portfolio>> = Object.fromEntries(
        portfolios.map((portfolio) => [portfolio.source, portfolio]),
      );
      if (userLedger) bySource.user = userLedger;
      return {
        version: 2,
        exportedAt: new Date().toISOString(),
        portfolios: bySource,
        batches,
        layouts,
        rhythms,
        columnTemplates,
      };
    },
    async importAll(backup: BackupFile) {
      const database = await db();
      const transaction = database.transaction(
        ["portfolios", "big-ledger", "batches", "layouts", "rhythms", "column-templates"],
        "readwrite",
      );
      for (const [source, portfolio] of Object.entries(backup.portfolios)) {
        if (!portfolio) continue;
        if (source === "user") await transaction.objectStore("big-ledger").put(portfolio);
        else await transaction.objectStore("portfolios").put(portfolio);
      }
      for (const batch of backup.batches) await transaction.objectStore("batches").put(batch);
      for (const layout of backup.layouts) await transaction.objectStore("layouts").put(layout);
      for (const record of backup.rhythms ?? []) await transaction.objectStore("rhythms").put(record);
      for (const template of backup.columnTemplates ?? []) await transaction.objectStore("column-templates").put(template);
      await transaction.done;
    },
  };
}
