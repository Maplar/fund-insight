import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { computeFundMetrics, createUserLedger, migratePortfolioDates, proposeFundMaster } from "@/src/domain";
import type { DashboardLayout, ImportBatch, Portfolio, PortfolioSource, Transaction } from "@/src/domain/types";
import { createPortfolioService } from "@/src/services";
import { buildPortfolioAnalytics } from "@/src/services/analytics";
import { createMemoryRepository } from "@/src/storage/memory";
import type { BackupFile, PortfolioRepository } from "@/src/storage/types";

function importedPortfolio() {
  const portfolio = structuredClone(realPortfolio);
  portfolio.source = "imported";
  portfolio.meta = { ...portfolio.meta, id: "imported", name: "导入账本" };
  return portfolio;
}

function makeRepository() {
  return createMemoryRepository({
    real: realPortfolio,
    demo: realPortfolio,
    imported: importedPortfolio(),
  });
}

function sampleTransaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-test-1",
    fundCode: "019172",
    platform: "招商银行",
    channel: "定投",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    shares: 5.5,
    nav: 1.81,
    tradeDate: "2026-12-01",
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

describe("transaction editing", () => {
  it("records an edit and persists the change", async () => {
    const repository = makeRepository();
    const service = createPortfolioService(repository);
    const first = realPortfolio.funds[0].transactions[0];
    const updated = await service.updateTransaction(
      "imported",
      "019172",
      first.id,
      { amount: first.amount + 1 },
      { reason: "核对截图" },
    );
    const tx = updated.funds[0].transactions.find((item) => item.id === first.id)!;
    expect(tx.amount).toBeCloseTo(first.amount + 1, 2);
    expect(tx.edits).toHaveLength(1);
    expect(tx.edits?.[0]).toMatchObject({ field: "amount", reason: "核对截图" });
    expect(tx.updatedAt).toBeTruthy();
  });

  it("upgrades a user-corrected date to L1 and keeps the raw dates", async () => {
    const ledger = createUserLedger("2026-11-15");
    const book = structuredClone(realPortfolio.funds[0]);
    book.transactions = [sampleTransaction({ id: "tx-user-date", fundCode: book.code, tradeDate: "2026-11-05" })];
    book.valuations = [];
    ledger.funds = [book];
    const repository = createMemoryRepository({ user: ledger });
    const service = createPortfolioService(repository);

    await service.updateTransaction("user", book.code, "tx-user-date", { confirmDate: "2026-11-06" }, {
      reason: "核对确认日",
    });
    const updated = await service.load("user");
    const tx = updated!.funds[0].transactions[0];
    expect(tx.dateTruth).toMatchObject({
      level: "L1",
      origin: "user-corrected",
      tradeDate: "2026-11-05",
      confirmDate: "2026-11-06",
      inferredFields: [],
    });
    expect(tx.rawDates).toEqual({ tradeDate: "2026-11-05", confirmDate: "2026-11-06" });
    expect(tx.edits?.some((edit) => edit.field === "confirmDate")).toBe(true);
  });

  it("supports undo and redo within the session", async () => {
    const repository = makeRepository();
    const service = createPortfolioService(repository);
    const first = realPortfolio.funds[0].transactions[0];
    await service.updateTransaction("imported", "019172", first.id, { amount: 99 });
    expect(service.canUndo()).toBe(true);
    expect(service.undoLabel()).toBe("编辑交易");

    const undone = await service.undo();
    const before = undone!.funds[0].transactions.find((item) => item.id === first.id)!;
    expect(before.amount).toBeCloseTo(first.amount, 2);
    expect(service.canRedo()).toBe(true);

    const redone = await service.redo();
    const after = redone!.funds[0].transactions.find((item) => item.id === first.id)!;
    expect(after.amount).toBe(99);
  });

  it("does not record a no-op edit", async () => {
    const service = createPortfolioService(makeRepository());
    const first = realPortfolio.funds[0].transactions[0];
    const updated = await service.updateTransaction("imported", "019172", first.id, {
      amount: first.amount,
    });
    const tx = updated.funds[0].transactions.find((item) => item.id === first.id)!;
    expect(tx.edits).toHaveLength(0);
  });
});

describe("funds and valuations", () => {
  it("adds a fund and archives it without deleting the book", async () => {
    const service = createPortfolioService(makeRepository());
    const master = proposeFundMaster({ code: "999999", name: "测试基金A" });
    const added = await service.addFund("imported", master);
    expect(added.funds).toHaveLength(3);

    const archived = await service.setFundStatus("imported", "999999", "archived");
    const book = archived.funds.find((item) => item.code === "999999")!;
    expect(book.fund.status).toBe("archived");
    expect(archived.funds).toHaveLength(3);
  });

  it("upserts a valuation by date and recomputes the cutoff", async () => {
    const service = createPortfolioService(makeRepository());
    const updated = await service.addValuation("imported", "019172", {
      id: "",
      date: "2026-11-04",
      marketValue: 1200,
      shares: 711.56,
      nav: 1.6864,
      source: "manual",
    });
    const book = updated.funds.find((item) => item.code === "019172")!;
    const valuation = book.valuations.find((item) => item.date === "2026-11-04")!;
    expect(valuation.marketValue).toBe(1200);
    expect(book.valuations.filter((item) => item.date === "2026-11-04")).toHaveLength(1);
    expect(computeFundMetrics(book).marketValue).toBe(1200);
  });
});

describe("import commit and rollback", () => {
  it("commits new funds and transactions behind a rollback snapshot", async () => {
    const repository = makeRepository();
    const service = createPortfolioService(repository);
    const master = proposeFundMaster({ code: "999999", name: "测试基金A" });
    const { portfolio, result } = await service.commitImport("imported", {
      kind: "manual",
      fileName: "测试导入.xlsx",
      newFunds: [master],
      updates: [
        {
          code: "999999",
          transactions: [sampleTransaction({ id: "tx-test-999", fundCode: "999999" })],
          valuations: [
            {
              id: "val-test-999",
              fundCode: "999999",
              date: "2026-12-01",
              marketValue: 55,
              shares: 5.5,
              nav: 10,
              source: "manual",
            },
          ],
        },
      ],
      skipped: 1,
      duplicates: 2,
      errors: 0,
    });

    expect(result.newFundCodes).toEqual(["999999"]);
    expect(portfolio.funds).toHaveLength(3);
    expect(portfolio.funds.find((book) => book.code === "999999")?.transactions).toHaveLength(1);
    expect(portfolio.asOfDate).toBe("2026-12-01");

    const batches = await service.listBatches("imported");
    expect(batches).toHaveLength(1);
    expect(batches[0].status).toBe("committed");
    expect(batches[0].summary.duplicates).toBe(2);

    const rolledBack = await service.rollbackBatch("imported", result.batchId);
    expect(rolledBack.funds).toHaveLength(2);
    const after = await service.listBatches("imported");
    expect(after[0].status).toBe("rolled_back");
  });

  it("refuses to roll back an older batch after a newer one", async () => {
    const service = createPortfolioService(makeRepository());
    const first = await service.commitImport("imported", {
      kind: "manual",
      newFunds: [],
      updates: [
        {
          code: "019172",
          transactions: [sampleTransaction({ id: "tx-batch-1", tradeDate: "2026-12-01" })],
          valuations: [],
        },
      ],
      skipped: 0,
      duplicates: 0,
      errors: 0,
    });
    await service.commitImport("imported", {
      kind: "manual",
      newFunds: [],
      updates: [
        {
          code: "019172",
          transactions: [sampleTransaction({ id: "tx-batch-2", tradeDate: "2026-12-02" })],
          valuations: [],
        },
      ],
      skipped: 0,
      duplicates: 0,
      errors: 0,
    });
    await expect(service.rollbackBatch("imported", first.result.batchId)).rejects.toThrow(
      "只能回滚最后一批",
    );
  });
});

describe("user-only backups", () => {
  const legacySources = ["real", "demo", "blank", "imported"] as const;
  const at = "2026-11-15T00:00:00.000Z";

  function userPortfolio(): Portfolio {
    const portfolio = createUserLedger("2026-11-15");
    const book = structuredClone(realPortfolio.funds[0]);
    book.sources.push({ id: "user-ocr-ref", kind: "ocr", label: "截图识别来源", addedAt: at });
    portfolio.funds = [book];
    return portfolio;
  }

  function batch(source: PortfolioSource, id = `batch-${source}`, status: ImportBatch["status"] = "committed"): ImportBatch {
    return {
      id,
      source,
      kind: "manual",
      importedAt: at,
      rowCount: 1,
      fundCodes: ["019172"],
      newFundCodes: [],
      status,
      rollbackSnapshotId: `snap-${id}`,
      summary: { transactions: 1, valuations: 0, skipped: 0, duplicates: 0, errors: 0 },
    };
  }

  function layout(source: PortfolioSource): DashboardLayout {
    return {
      source,
      version: 1,
      locked: false,
      items: [{ id: `core-${source}`, type: "core-metrics", x: 0, y: 0, w: 6, h: 2 }],
    };
  }

  function validBackup(): BackupFile {
    return {
      version: 2,
      exportedAt: at,
      portfolios: { user: userPortfolio() },
      batches: [batch("user")],
      layouts: [layout("user")],
    };
  }

  async function mixedRepository(user: Portfolio | null = createUserLedger("2026-11-15")) {
    const repository = createMemoryRepository(user ? { user } : undefined);
    for (const source of legacySources) {
      const portfolio = structuredClone(realPortfolio);
      portfolio.source = source;
      portfolio.meta.id = source;
      const legacyBatch = batch(source);
      await repository.savePortfolio(portfolio);
      await repository.saveBatch(legacyBatch);
      await repository.saveLayout(layout(source));
      await repository.saveSnapshot({
        id: legacyBatch.rollbackSnapshotId,
        source,
        createdAt: at,
        portfolio,
      });
    }
    if (user) {
      await repository.saveSnapshot({ id: "snap-user-history", source: "user", createdAt: at, portfolio: user });
    }
    return repository;
  }

  async function storedState(repository: PortfolioRepository) {
    const backup = await repository.exportAll();
    return {
      portfolios: backup.portfolios,
      batches: backup.batches,
      layouts: backup.layouts,
      snapshots: await Promise.all(
        [...legacySources.map((source) => `snap-batch-${source}`), "snap-user-history", "snap-batch-user"]
          .map((id) => repository.getSnapshot(id)),
      ),
    };
  }

  it("exports an empty user ledger without legacy seeds or storage changes", async () => {
    const repository = await mixedRepository();
    const before = await storedState(repository);

    const backup = await createPortfolioService(repository).exportBackup();

    expect(backup).toEqual({
      version: 2,
      exportedAt: expect.any(String),
      portfolios: { user: createUserLedger("2026-11-15") },
      batches: [],
      layouts: [],
    });
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(await storedState(repository)).toEqual(before);
  });

  it("round-trips user contents, provenance, every batch status and one layout without legacy data", async () => {
    const user = userPortfolio();
    const repository = await mixedRepository(user);
    const userBatches = [
      batch("user", "batch-user-draft", "draft"),
      batch("user", "batch-user-committed", "committed"),
      batch("user", "batch-user-rolled-back", "rolled_back"),
    ];
    for (const item of userBatches) await repository.saveBatch(item);
    await repository.saveLayout(layout("user"));
    const before = await storedState(repository);

    const backup = await createPortfolioService(repository).exportBackup();
    expect(backup.portfolios).toEqual({ user: migratePortfolioDates(user) });
    expect(backup.batches).toEqual(userBatches);
    expect(backup.layouts).toEqual([layout("user")]);
    expect(backup).not.toHaveProperty("snapshots");
    expect(await storedState(repository)).toEqual(before);

    const restored = createMemoryRepository();
    await createPortfolioService(restored).importBackup(JSON.parse(JSON.stringify(backup)) as BackupFile);
    expect(await restored.getPortfolio("user")).toEqual(migratePortfolioDates(user));
    expect(await restored.listBatches()).toEqual(userBatches);
    expect(await restored.loadLayout("user")).toEqual(layout("user"));
    for (const source of legacySources) expect(await restored.getPortfolio(source)).toBeNull();
  });

  it("round-trips a PDF import batch through the user backup", async () => {
    const user = userPortfolio();
    const repository = await mixedRepository(user);
    const pdfBatch = { ...batch("user", "batch-user-pdf", "committed"), kind: "pdf" as const };
    await repository.saveBatch(pdfBatch);
    const backup = await createPortfolioService(repository).exportBackup();
    const restored = createMemoryRepository();
    await createPortfolioService(restored).importBackup(JSON.parse(JSON.stringify(backup)) as BackupFile);
    expect((await restored.listBatches()).find((item) => item.id === "batch-user-pdf")?.kind).toBe("pdf");
  });

  it("restores exported optional values and missing values without breaking analytics", async () => {
    const user = userPortfolio();
    const book = user.funds[0];
    book.fund = { ...book.fund, shareClass: "A", note: "基金备注" };
    const transaction = sampleTransaction({
      confidence: 0.9, navDate: "2026-12-01", confirmDate: "2026-12-02", availableDate: "2026-12-03",
      orderNo: "order-1", note: "交易备注", rawTypeText: "买入", rawStatusText: "已确认",
      batchId: "batch-user", counterpartyFundCode: "", conversionGroupId: "", originalFundCode: book.code,
      rawText: "原始交易", createdAt: at, updatedAt: at,
      edits: [
        { id: "edit-1", at, field: "shares", from: null, to: 5.5, reason: "核对份额" },
        { id: "edit-2", at, field: "note", from: "旧备注", to: "交易备注" },
        { id: "edit-3", at, field: "confidence", from: 0.8, to: null },
      ],
    });
    const valuation = {
      id: "val-optional", fundCode: book.code, date: "2026-12-03", marketValue: 10,
      shares: 5.5, nav: 1.81, source: "manual" as const, note: "估值备注", batchId: "batch-user", createdAt: at,
    };
    book.transactions = [transaction];
    book.valuations = [valuation];
    book.plan = { fundCode: book.code, weeklyAmount: 10, monthlyPlan: 40, dayOfWeek: 1, note: "每周定投" };
    book.sources.push({ id: "source-optional", kind: "manual", label: "手动来源", addedAt: at, platform: "手动", batchId: "batch-user" });
    for (const missing of [undefined, null]) {
      const suffix = missing === null ? "null" : "omitted";
      const missingBook = structuredClone(book);
      missingBook.code = suffix;
      missingBook.fund.code = suffix;
      Object.assign(missingBook.fund, { shareClass: missing, note: missing });
      missingBook.transactions = [Object.assign(sampleTransaction({ id: `tx-${suffix}`, fundCode: suffix }), {
        shares: missing, nav: missing, confidence: missing, navDate: missing, confirmDate: missing, availableDate: missing,
        orderNo: missing, note: missing, rawTypeText: missing, rawStatusText: missing, batchId: missing,
        counterpartyFundCode: missing, conversionGroupId: missing, originalFundCode: missing, rawText: missing,
        createdAt: missing, updatedAt: missing,
      })];
      missingBook.valuations = [Object.assign({ ...valuation, id: `val-${suffix}`, fundCode: suffix }, {
        shares: missing, nav: missing, note: missing, batchId: missing, createdAt: missing,
      })];
      delete missingBook.plan;
      missingBook.sources = [];
      user.funds.push(missingBook);
    }
    book.transactions.push(sampleTransaction({ id: "tx-zero", shares: 0, nav: 0, confidence: 0 }));
    book.valuations.push({ ...valuation, id: "val-zero", date: "2026-12-04", shares: 0, nav: 0 });
    const expected = JSON.parse(JSON.stringify(user)) as Portfolio;
    const backup = await createPortfolioService(createMemoryRepository({ user })).exportBackup();
    const restored = createMemoryRepository();

    await createPortfolioService(restored).importBackup(JSON.parse(JSON.stringify(backup)) as BackupFile);

    const restoredUser = await restored.getPortfolio("user");
    expect(restoredUser).toStrictEqual(migratePortfolioDates(expected));
    expect(restoredUser!.funds[0].transactions[0]).toMatchObject({ shares: 5.5, nav: 1.81, confidence: 0.9 });
    expect(restoredUser!.funds[0].valuations[0]).toMatchObject({ shares: 5.5, nav: 1.81 });
    for (const field of ["shares", "nav", "confidence"]) {
      expect(restoredUser!.funds[1].transactions[0]).not.toHaveProperty(field);
      expect(restoredUser!.funds[2].transactions[0]).toHaveProperty(field, null);
    }
    for (const field of ["shares", "nav"]) {
      expect(restoredUser!.funds[1].valuations[0]).not.toHaveProperty(field);
      expect(restoredUser!.funds[2].valuations[0]).toHaveProperty(field, null);
    }
    expect(() => buildPortfolioAnalytics(restoredUser!)).not.toThrow();
  });

  it("preserves a null plan note through backup restore, analytics and re-export", async () => {
    const user = userPortfolio();
    const book = user.funds[0];
    book.plan = { fundCode: book.code, weeklyAmount: 10, monthlyPlan: 40, dayOfWeek: 1 };
    Object.assign(book.plan, { note: null });
    const backup = await createPortfolioService(createMemoryRepository({ user })).exportBackup();
    const restored = createMemoryRepository();
    const service = createPortfolioService(restored);

    await service.importBackup(JSON.parse(JSON.stringify(backup)) as BackupFile);

    const restoredUser = await restored.getPortfolio("user");
    expect(restoredUser!.funds[0].plan!.note).toBeNull();
    expect(() => buildPortfolioAnalytics(restoredUser!)).not.toThrow();
    const reexported = JSON.parse(JSON.stringify(await service.exportBackup())) as BackupFile;
    expect(reexported.portfolios.user!.funds[0].plan!.note).toBeNull();
  });

  it("preserves a null edit reason through backup restore, analytics and re-export", async () => {
    const user = userPortfolio();
    const book = user.funds[0];
    book.transactions = [sampleTransaction({
      edits: [{ id: "edit-null-reason", at, field: "shares", from: 5, to: 5.5 }],
    })];
    Object.assign(book.transactions[0].edits![0], { reason: null });
    const backup = await createPortfolioService(createMemoryRepository({ user })).exportBackup();
    const restored = createMemoryRepository();
    const service = createPortfolioService(restored);

    await service.importBackup(JSON.parse(JSON.stringify(backup)) as BackupFile);

    const restoredUser = await restored.getPortfolio("user");
    expect(restoredUser!.funds[0].transactions[0].edits![0].reason).toBeNull();
    expect(() => buildPortfolioAnalytics(restoredUser!)).not.toThrow();
    const reexported = JSON.parse(JSON.stringify(await service.exportBackup())) as BackupFile;
    expect(reexported.portfolios.user!.funds[0].transactions[0].edits![0].reason).toBeNull();
  });

  it.each(["platform", "batchId"] as const)("preserves a null source %s through backup restore, analytics and re-export", async (field) => {
    const user = userPortfolio();
    const book = user.funds[0];
    book.sources = [{ id: "source-null-text", kind: "manual", label: "来源", addedAt: at, platform: "手动", batchId: "batch-user" }];
    Object.assign(book.sources[0], { [field]: null });
    const backup = await createPortfolioService(createMemoryRepository({ user })).exportBackup();
    const restored = createMemoryRepository();
    const service = createPortfolioService(restored);

    await service.importBackup(JSON.parse(JSON.stringify(backup)) as BackupFile);

    const restoredUser = await restored.getPortfolio("user");
    expect(restoredUser!.funds[0].sources[0][field]).toBeNull();
    expect(() => buildPortfolioAnalytics(restoredUser!)).not.toThrow();
    const reexported = JSON.parse(JSON.stringify(await service.exportBackup())) as BackupFile;
    expect(reexported.portfolios.user!.funds[0].sources[0][field]).toBeNull();
  });

  it("filters a mixed backup by record source even when fund codes overlap", async () => {
    const repository = await mixedRepository();
    const before = await storedState(repository);
    const backup = validBackup();
    // Keep a user batch unrelated to the current funds; scope is not a fund-code join.
    backup.batches[0].fundCodes = ["999999"];
    for (const source of legacySources) {
      const changed = structuredClone(realPortfolio);
      changed.source = source;
      changed.meta.name = "不应写入的旧源";
      backup.portfolios[source] = changed;
      backup.batches.push({ ...batch(source), rowCount: 99 });
      backup.layouts.push({ ...layout(source), locked: true });
    }
    const originalBackup = structuredClone(backup);

    await createPortfolioService(repository).importBackup(backup);

    const after = await storedState(repository);
    expect(after.portfolios).toEqual({
      ...before.portfolios,
      user: migratePortfolioDates(backup.portfolios.user as Portfolio),
    });
    expect(after.batches).toEqual([...before.batches, backup.batches[0]]);
    expect(after.layouts).toEqual([...before.layouts, layout("user")]);
    expect(after.snapshots).toEqual(before.snapshots);
    expect(backup).toEqual(originalBackup);
  });

  it("overwrites matching user keys but preserves user batches omitted from the backup", async () => {
    const repository = await mixedRepository();
    const retained = batch("user", "batch-user-retained", "rolled_back");
    await repository.saveBatch(retained);
    await repository.saveBatch({ ...batch("user"), rowCount: 77 });
    await repository.saveLayout({ ...layout("user"), locked: true });
    const backup = validBackup();
    const before = await storedState(repository);

    await createPortfolioService(repository).importBackup(backup);

    const after = await storedState(repository);
    expect(after.portfolios).toEqual({
      ...before.portfolios,
      user: migratePortfolioDates(backup.portfolios.user as Portfolio),
    });
    expect(after.batches).toEqual([
      ...before.batches.filter((item) => item.id !== "batch-user"),
      batch("user"),
    ]);
    expect(after.layouts).toEqual([
      ...before.layouts.filter((item) => item.source !== "user"),
      layout("user"),
    ]);
    expect(after.snapshots).toEqual(before.snapshots);
  });

  it("preserves existing user batches and layout when the backup omits them", async () => {
    const repository = await mixedRepository(userPortfolio());
    await repository.saveBatch(batch("user"));
    await repository.saveLayout(layout("user"));
    const before = await storedState(repository);
    const emptyUser = createUserLedger("2026-11-16");

    await createPortfolioService(repository).importBackup({
      version: 2, exportedAt: at, portfolios: { user: emptyUser }, batches: [], layouts: [],
    });

    expect(await storedState(repository)).toEqual({
      ...before,
      portfolios: { ...before.portfolios, user: emptyUser },
    });
  });

  const invalidBackups: [string, (backup: BackupFile) => unknown][] = [
    ["legacy-only", (backup) => ({ ...backup, portfolios: { real: realPortfolio, imported: importedPortfolio() } })],
    ["null user", (backup) => ({ ...backup, portfolios: { user: null } })],
    ...legacySources.map((source): [string, (backup: BackupFile) => unknown] => [
      `user masquerading as ${source}`,
      (backup) => ({ ...backup, portfolios: { user: { ...userPortfolio(), source } } }),
    ]),
    ["null backup", () => null],
    ["array backup", () => []],
    ["wrong version", (backup) => ({ ...backup, version: 1 })],
    ["null portfolios", (backup) => ({ ...backup, portfolios: null })],
    ["array portfolios", (backup) => ({ ...backup, portfolios: [] })],
    ["missing portfolios", (backup) => ({ ...backup, portfolios: undefined })],
    ["primitive user", (backup) => ({ ...backup, portfolios: { user: "user" } })],
    ["incomplete user", (backup) => ({ ...backup, portfolios: { user: { source: "user" } } })],
    ["invalid user funds", (backup) => ({ ...backup, portfolios: { user: { ...userPortfolio(), funds: null } } })],
    ["invalid user metadata", (backup) => ({ ...backup, portfolios: { user: { ...userPortfolio(), meta: null } } })],
    ["missing batches", (backup) => ({ ...backup, batches: undefined })],
    ["non-array batches", (backup) => ({ ...backup, batches: {} })],
    ["null batch after valid batch", (backup) => ({ ...backup, batches: [...backup.batches, null] })],
    ["user batch without an ID", (backup) => ({ ...backup, batches: [{ ...batch("user"), id: "" }] })],
    ["batch without a source", (backup) => ({ ...backup, batches: [{ ...batch("user"), source: undefined }] })],
    ["missing layouts", (backup) => ({ ...backup, layouts: undefined })],
    ["non-array layouts", (backup) => ({ ...backup, layouts: {} })],
    ["null layout after valid layout", (backup) => ({ ...backup, layouts: [...backup.layouts, null] })],
    ["user layout without items", (backup) => ({ ...backup, layouts: [{ ...layout("user"), items: null }] })],
    ["layout without a source", (backup) => ({ ...backup, layouts: [{ ...layout("user"), source: undefined }] })],
    ["invalid date truth level", (backup) => {
      const user = userPortfolio();
      const book = user.funds[0];
      return {
        ...backup,
        portfolios: {
          user: {
            ...user,
            funds: [{
              ...book,
              transactions: [{
                ...book.transactions[0],
                dateTruth: { level: "L9", anchor: "2026-12-01", anchorKind: "trade", origin: "document", inferredFields: [] },
              }],
            }],
          },
        },
      };
    }],
    ["invalid raw dates", (backup) => {
      const user = userPortfolio();
      const book = user.funds[0];
      return {
        ...backup,
        portfolios: {
          user: {
            ...user,
            funds: [{
              ...book,
              transactions: [{ ...book.transactions[0], rawDates: { tradeDate: {} } }],
            }],
          },
        },
      };
    }],
    ["null fund after a valid fund", (backup) => ({ ...backup, portfolios: { user: { ...userPortfolio(), funds: [...userPortfolio().funds, null] } } })],
    ...[
      ["code", null], ["fund", null], ["transactions", null], ["valuations", null],
      ["cleaningCases", null], ["sources", null], ["batches", null],
      ["transactions", [null]], ["valuations", [null]], ["cleaningCases", [null]],
      ["plan", null], ["plan", "weekly"], ["plan", []], ["plan", {}],
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `fund ${field} is ${JSON.stringify(value)}`,
      (backup) => ({ ...backup, portfolios: { user: { ...userPortfolio(), funds: [{ ...userPortfolio().funds[0], [field as string]: value }] } } }),
    ]),
    ...[
      ["code", null], ["name", {}], ["shortName", null], ["aliases", null],
      ["aliases", [null]], ["platforms", null], ["shareClass", {}], ["note", {}],
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `fund master ${field} is ${JSON.stringify(value)}`,
      (backup) => {
        const user = userPortfolio();
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...user.funds[0], fund: { ...user.funds[0].fund, [field as string]: value } }] } } };
      },
    ]),
    ...[
      ["transactions", "id"], ["transactions", "tradeDate"],
      ["valuations", "id"], ["valuations", "date"],
    ].map(([container, field]): [string, (backup: BackupFile) => unknown] => [
      `fund ${container} has invalid ${field}`,
      (backup) => {
        const user = userPortfolio();
        const book = user.funds[0];
        const rows = container === "transactions" ? book.transactions : book.valuations;
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...book, [container]: [{ ...rows[0], [field]: null }] }] } } };
      },
    ]),
    ...[
      ["transactions", "shares"], ["transactions", "nav"], ["transactions", "confidence"],
      ["valuations", "shares"], ["valuations", "nav"],
    ].flatMap(([container, field]) => ["5.5", {}, true, NaN, Infinity, -Infinity].map((value): [string, (backup: BackupFile) => unknown] => [
      `fund ${container} ${field} is ${String(value)}`,
      (backup) => {
        const user = userPortfolio();
        const book = user.funds[0];
        const row = container === "transactions" ? sampleTransaction() : book.valuations[0];
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...book, [container]: [{ ...row, [field]: value }] }] } } };
      },
    ])),
    ...[
      ...["navDate", "confirmDate", "availableDate", "orderNo", "note", "rawTypeText", "rawStatusText", "batchId",
        "counterpartyFundCode", "conversionGroupId", "originalFundCode", "rawText", "createdAt", "updatedAt"]
        .map((field) => ["transactions", field]),
      ...["note", "batchId", "createdAt"].map((field) => ["valuations", field]),
    ].map(([container, field]): [string, (backup: BackupFile) => unknown] => [
      `fund ${container} has object ${field}`,
      (backup) => {
        const user = userPortfolio();
        const book = user.funds[0];
        const row = container === "transactions" ? sampleTransaction() : book.valuations[0];
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...book, [container]: [{ ...row, [field]: {} }] }] } } };
      },
    ]),
    ...[
      ["fundCode", undefined], ["fundCode", {}],
      ...["weeklyAmount", "monthlyPlan", "dayOfWeek"].flatMap((field) =>
        [undefined, null, "10", {}, NaN, Infinity, -Infinity].map((value) => [field, value])),
      ["note", {}],
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `fund plan ${field} is ${String(value)}`,
      (backup) => {
        const user = userPortfolio();
        const book = user.funds[0];
        const plan = { fundCode: book.code, weeklyAmount: 10, monthlyPlan: 40, dayOfWeek: 1, [field as string]: value };
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...book, plan }] } } };
      },
    ]),
    ...[
      ...["from", "to"].flatMap((field) => [undefined, {}, [], true, NaN, Infinity, -Infinity].map((value) => [field, value])),
      ["reason", {}],
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `transaction edit ${field} is ${String(value)}`,
      (backup) => {
        const user = userPortfolio();
        const book = user.funds[0];
        const edit = { id: "edit-invalid", at, field: "shares", from: null, to: 5.5, [field as string]: value };
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...book, transactions: [{ ...sampleTransaction(), edits: [edit] }] }] } } };
      },
    ]),
    ...[
      ...["kind", "label", "addedAt"].flatMap((field) => [undefined, null, {}].map((value) => [field, value])),
      ...["platform", "batchId"].map((field) => [field, {}]),
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `fund source ${field} is ${String(value)}`,
      (backup) => {
        const user = userPortfolio();
        const book = user.funds[0];
        const ref = { id: "source-invalid", kind: "manual", label: "来源", addedAt: at, [field as string]: value };
        return { ...backup, portfolios: { user: { ...user, funds: [{ ...book, sources: [ref] }] } } };
      },
    ]),
    ...["conversionLinks", "cleaningCases"].map((field): [string, (backup: BackupFile) => unknown] => [
      `null user ${field} element`,
      (backup) => ({ ...backup, portfolios: { user: { ...userPortfolio(), [field]: [null] } } }),
    ]),
    ...[
      ["importedAt", undefined], ["importedAt", 123], ["importedAt", "not-a-date"],
      ["status", undefined], ["status", "unknown"], ["kind", undefined], ["kind", "unknown"],
      ["rollbackSnapshotId", undefined], ["rollbackSnapshotId", ""],
      ["fundCodes", null], ["newFundCodes", null], ["fundCodes", [null]],
      ["rowCount", "1"], ["summary", null], ["summary", { transactions: 1 }], ["fileName", {}],
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `bad user batch ${field} after a valid batch (${JSON.stringify(value)})`,
      (backup) => ({ ...backup, batches: [...backup.batches, { ...batch("user", "batch-user-invalid"), [field as string]: value }] }),
    ]),
    ...[
      ["locked", "true"], ["version", undefined], ["items", [null]],
      ["items", [{ id: null, type: "core-metrics", x: 0, y: 0, w: 6, h: 2 }]],
      ["items", [{ id: "core", type: "core-metrics", x: {}, y: 0, w: 6, h: 2 }]],
    ].map(([field, value]): [string, (backup: BackupFile) => unknown] => [
      `bad user layout ${field} (${JSON.stringify(value)})`,
      (backup) => ({ ...backup, layouts: [{ ...layout("user"), [field as string]: value }] }),
    ]),
  ];

  it.each(invalidBackups)("rejects %s before changing stored data or history", async (_name, invalidate) => {
    const repository = await mixedRepository();
    const service = createPortfolioService(repository);
    await service.addFund("user", proposeFundMaster({ code: "999991", name: "保留撤销" }));
    await service.addFund("user", proposeFundMaster({ code: "999992", name: "保留重做" }));
    await service.undo();
    const before = await storedState(repository);

    await expect(service.importBackup(invalidate(validBackup()) as BackupFile)).rejects.toThrow(/备份/);

    expect(await storedState(repository)).toEqual(before);
    expect((await service.redo())?.funds.map((book) => book.code)).toEqual(["999991", "999992"]);
    await service.undo();
    expect((await service.undo())?.funds).toEqual([]);
  });

  it.each([
    ["imported", "user"], ["user", "imported"], ["imported", "imported"],
  ] as const)("rejects a restore referencing snapshot source=%s / portfolio.source=%s without writes", async (snapshotSource, portfolioSource) => {
    const repository = await mixedRepository();
    const snapshotId = "snap-batch-imported";
    await repository.saveSnapshot({
      id: snapshotId, source: snapshotSource, createdAt: at,
      portfolio: { ...userPortfolio(), source: portfolioSource },
    });
    const service = createPortfolioService(repository);
    await service.addFund("user", proposeFundMaster({ code: "999991", name: "保留撤销" }));
    await service.addFund("user", proposeFundMaster({ code: "999992", name: "保留重做" }));
    await service.undo();
    const before = await storedState(repository);
    const backup = validBackup();
    backup.batches.push({ ...batch("user", "batch-user-bad-reference"), rollbackSnapshotId: snapshotId });

    await expect(service.importBackup(backup)).rejects.toThrow(/快照.*来源/);

    expect(await storedState(repository)).toEqual(before);
    expect((await service.redo())?.funds.map((book) => book.code)).toEqual(["999991", "999992"]);
    await service.undo();
    expect((await service.undo())?.funds).toEqual([]);
  });

  it.each((["user", "blank", "imported"] as const).flatMap((source) =>
    (["source", "portfolio.source"] as const).map((mismatch) => ({ source, mismatch })),
  ))("refuses an existing bad rollback reference for $source ($mismatch) without writes", async ({ source, mismatch }) => {
    const repository = await mixedRepository();
    const snapshotId = "snap-batch-user";
    const otherSource = source === "imported" ? "user" : "imported";
    await repository.saveBatch({ ...batch(source, "batch-bad-reference"), rollbackSnapshotId: snapshotId });
    await repository.saveSnapshot({
      id: snapshotId, source: mismatch === "source" ? otherSource : source, createdAt: at,
      portfolio: { ...userPortfolio(), source: mismatch === "portfolio.source" ? otherSource : source },
    });
    const service = createPortfolioService(repository);
    await service.addFund("user", proposeFundMaster({ code: "999991", name: "保留撤销" }));
    await service.addFund("user", proposeFundMaster({ code: "999992", name: "保留重做" }));
    await service.undo();
    const before = await storedState(repository);

    await expect(service.rollbackBatch(source, "batch-bad-reference")).rejects.toThrow(/快照.*来源/);

    expect(await storedState(repository)).toEqual(before);
    expect((await service.redo())?.funds.map((book) => book.code)).toEqual(["999991", "999992"]);
    await service.undo();
    expect((await service.undo())?.funds).toEqual([]);
  });

  it.each(legacySources)("rejects a user batch ID colliding with %s before any write", async (source) => {
    const repository = await mixedRepository();
    const before = await storedState(repository);
    const backup = validBackup();
    backup.batches.push(batch("user", `batch-${source}`));

    await expect(createPortfolioService(repository).importBackup(backup)).rejects.toThrow(/批次.*冲突/);

    expect(await storedState(repository)).toEqual(before);
  });

  it("refuses to export without a user ledger instead of migrating legacy data", async () => {
    const repository = await mixedRepository(null);
    const before = await storedState(repository);

    await expect(createPortfolioService(repository).exportBackup()).rejects.toThrow(/我的大账本|user/);

    expect(await repository.getPortfolio("user")).toBeNull();
    expect(await storedState(repository)).toEqual(before);
  });

  it.each(["invalid backup", "batch collision", "storage failure"])("preserves working undo and redo after %s", async (failure) => {
    const repository = await mixedRepository();
    const service = createPortfolioService(failure === "storage failure" ? {
      ...repository,
      async importAll() { throw new Error("备份存储不可用"); },
    } : repository);
    await service.addFund("user", proposeFundMaster({ code: "999991", name: "第一只基金" }));
    await service.addFund("user", proposeFundMaster({ code: "999992", name: "第二只基金" }));
    await service.undo();
    const before = await storedState(repository);
    const backup = validBackup();
    if (failure === "invalid backup") backup.portfolios.user = null;
    if (failure === "batch collision") backup.batches.push(batch("user", "batch-demo"));

    await expect(service.importBackup(backup)).rejects.toThrow();

    expect(await storedState(repository)).toEqual(before);
    expect(service.canUndo()).toBe(true);
    expect(service.canRedo()).toBe(true);
    expect((await service.redo())?.funds.map((book) => book.code)).toEqual(["999991", "999992"]);
    await service.undo();
    expect((await service.undo())?.funds).toEqual([]);
  });

  it("clears undo and redo only after a successful restore", async () => {
    const repository = await mixedRepository();
    const service = createPortfolioService(repository);
    await service.addFund("user", proposeFundMaster({ code: "999991", name: "第一只基金" }));
    await service.addFund("user", proposeFundMaster({ code: "999992", name: "第二只基金" }));
    await service.undo();
    expect(service.canUndo()).toBe(true);
    expect(service.canRedo()).toBe(true);

    await service.importBackup(validBackup());
    const after = await storedState(repository);

    expect(service.canUndo()).toBe(false);
    expect(service.canRedo()).toBe(false);
    expect(await service.undo()).toBeNull();
    expect(await service.redo()).toBeNull();
    expect(await storedState(repository)).toEqual(after);
  });

  it("cannot roll back a batch restored into a new repository without its snapshot", async () => {
    const repository = createMemoryRepository({ user: createUserLedger("2026-11-15") });
    const service = createPortfolioService(repository);
    const { result } = await service.commitImport("user", {
      kind: "manual",
      newFunds: [proposeFundMaster({ code: "019172", name: "测试基金" })],
      updates: [{ code: "019172", transactions: [sampleTransaction()], valuations: [] }],
      skipped: 0, duplicates: 0, errors: 0,
    });
    const committed = (await repository.listBatches("user"))[0];
    expect(await repository.getSnapshot(committed.rollbackSnapshotId)).not.toBeNull();
    const backup = await service.exportBackup();
    expect(backup).not.toHaveProperty("snapshots");
    const restored = createMemoryRepository();
    const restoredService = createPortfolioService(restored);
    await restoredService.importBackup(backup);
    const before = await storedState(restored);

    await expect(restoredService.rollbackBatch("user", result.batchId)).rejects.toThrow("批次快照已丢失");

    expect(await restored.getSnapshot(committed.rollbackSnapshotId)).toBeNull();
    expect(await storedState(restored)).toEqual(before);
    expect(restoredService.canUndo()).toBe(false);
  });
});

describe("reset", () => {
  it("clears the imported source", async () => {
    const repository = createMemoryRepository({ imported: realPortfolio });
    const service = createPortfolioService(repository);
    expect(await service.resetSource("imported")).toBeNull();
    expect(await repository.getPortfolio("imported")).toBeNull();
    expect(service.canUndo()).toBe(true);
  });
});
