import { describe, expect, it } from "vitest";
import legacyReal from "../fixtures/legacy-real-portfolio.json";
import { demoPortfolio, realPortfolio } from "@/src/data";
import { createBlankPortfolio } from "@/src/domain";
import { ensureSeeded, readLegacyImported, LEGACY_STORAGE_KEY } from "@/src/storage";
import { applyIdentityColors } from "@/src/storage/seed";
import { createMemoryRepository } from "@/src/storage/memory";
import type { DashboardLayout, ImportBatch, SnapshotRecord } from "@/src/domain/types";

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    has: (key: string) => values.has(key),
  };
}

const layout: DashboardLayout = {
  source: "real",
  version: 1,
  locked: false,
  items: [{ id: "core", type: "core-metrics", x: 0, y: 0, w: 6, h: 2 }],
};

describe("memory repository", () => {
  it("saves and reads a portfolio by source", async () => {
    const repository = createMemoryRepository();
    await repository.savePortfolio(realPortfolio);
    const loaded = await repository.getPortfolio("real");
    expect(loaded?.funds).toHaveLength(2);
    expect(loaded?.source).toBe("real");
    expect(await repository.getPortfolio("demo")).toBeNull();
  });

  it("replaces or appends a fund book", async () => {
    const repository = createMemoryRepository({ real: realPortfolio });
    const book = structuredClone(realPortfolio.funds[0]);
    book.fund.note = "测试";
    const saved = await repository.saveFundBook("real", book);
    expect(saved.funds.find((item) => item.code === book.code)?.fund.note).toBe("测试");

    const extra = structuredClone(realPortfolio.funds[1]);
    extra.code = "999999";
    extra.fund.code = "999999";
    const appended = await repository.saveFundBook("real", extra);
    expect(appended.funds).toHaveLength(3);
  });

  it("keeps layouts separate per source", async () => {
    const repository = createMemoryRepository();
    await repository.saveLayout(layout);
    await repository.saveLayout({ ...layout, source: "demo", locked: true });
    expect((await repository.loadLayout("real"))?.locked).toBe(false);
    expect((await repository.loadLayout("demo"))?.locked).toBe(true);
  });

  it("stores and prunes snapshots", async () => {
    const repository = createMemoryRepository();
    const snapshot: SnapshotRecord = {
      id: "snap-1",
      source: "real",
      createdAt: "2026-11-07T00:00:00.000Z",
      portfolio: realPortfolio,
    };
    await repository.saveSnapshot(snapshot);
    await repository.saveSnapshot({ ...snapshot, id: "snap-2" });
    expect((await repository.getSnapshot("snap-1"))?.portfolio.funds).toHaveLength(2);
    await repository.pruneSnapshots(["snap-2"]);
    expect(await repository.getSnapshot("snap-1")).toBeNull();
    expect(await repository.getSnapshot("snap-2")).not.toBeNull();
  });

  it("removes snapshots owned by cleared batches", async () => {
    const repository = createMemoryRepository({ blank: createBlankPortfolio("2026-11-15") });
    const batch: ImportBatch = {
      id: "batch-blank",
      source: "blank",
      kind: "manual",
      importedAt: "2026-11-15T00:00:00.000Z",
      rowCount: 1,
      fundCodes: [],
      newFundCodes: [],
      status: "committed",
      rollbackSnapshotId: "snap-blank",
      summary: { transactions: 0, valuations: 0, skipped: 0, duplicates: 0, errors: 0 },
    };
    const snapshot: SnapshotRecord = {
      id: "snap-blank",
      source: "blank",
      createdAt: "2026-11-15T00:00:00.000Z",
      portfolio: createBlankPortfolio("2026-11-15"),
    };
    await repository.saveBatch(batch);
    await repository.saveSnapshot(snapshot);

    await repository.clearSource("blank");

    expect(await repository.getSnapshot("snap-blank")).toBeNull();
    expect(await repository.listBatches("blank")).toHaveLength(0);
  });

  it("exports and restores a backup", async () => {
    const repository = createMemoryRepository({ real: realPortfolio });
    await repository.saveLayout(layout);
    const backup = await repository.exportAll();
    expect(backup.version).toBe(2);
    expect(backup.portfolios.real?.funds).toHaveLength(2);

    const restored = createMemoryRepository();
    await restored.importAll(backup);
    expect((await restored.getPortfolio("real"))?.funds).toHaveLength(2);
    expect((await restored.loadLayout("real"))?.items).toHaveLength(1);
  });
});

describe("identity color migration", () => {
  it("updates the old default colors but keeps custom colors", () => {
    const portfolio = structuredClone(realPortfolio);
    portfolio.funds[0].fund.color = "#3F5B8A";
    portfolio.funds[1].fund.color = "#123456";
    expect(applyIdentityColors(portfolio)).toBe(true);
    expect(portfolio.funds[0].fund.color).toBe("#0071E3");
    expect(portfolio.funds[1].fund.color).toBe("#123456");
  });
});

describe("seeding", () => {
  it("seeds real and demo once", async () => {
    const repository = createMemoryRepository();
    await ensureSeeded(repository, fakeStorage());
    expect((await repository.getPortfolio("real"))?.funds).toHaveLength(2);
    expect((await repository.getPortfolio("demo"))?.funds).toHaveLength(3);
  });

  it("migrates the legacy localStorage portfolio and removes the key", async () => {
    const storage = fakeStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        state: { source: "imported", dateBasis: "trade", imported: legacyReal },
        version: 1,
      }),
    });
    expect(readLegacyImported(storage)).not.toBeNull();
    const repository = createMemoryRepository();
    await ensureSeeded(repository, storage);
    const imported = await repository.getPortfolio("imported");
    expect(imported?.source).toBe("imported");
    expect(imported?.funds).toHaveLength(2);
    expect(storage.has(LEGACY_STORAGE_KEY)).toBe(false);
  });

  it("ignores an already migrated portfolio", async () => {
    const storage = fakeStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({ state: { imported: demoPortfolio } }),
    });
    expect(readLegacyImported(storage)).toBeNull();
  });
});
