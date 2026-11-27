import { describe, expect, it } from "vitest";
import { createUserLedger } from "@/src/domain";
import type { Portfolio, RhythmRecord } from "@/src/domain/types";
import { createPortfolioService } from "@/src/services";
import { createMemoryRepository } from "@/src/storage/memory";

function userPortfolio(): Portfolio {
  return createUserLedger("2026-04-01");
}

function record(): RhythmRecord {
  return {
    key: "user:022436",
    fundCode: "022436",
    segments: [{
      id: "seg-022436-2026-01-1",
      fundCode: "022436",
      startDate: "2026-01-01",
      anchorDay: 20,
      windowDays: 5,
      referenceAmount: 100,
      amountTolerance: 0.3,
      mode: "monthly",
      origin: "inferred",
    }],
    overrides: [{ month: "2026-03", status: "paused", reason: "春节暂停", at: "2026-03-01" }],
  };
}

describe("rhythm persistence and backup", () => {
  it("preserves user rhythms so clearing the ledger can still be undone", async () => {
    const repository = createMemoryRepository();
    await repository.saveRhythms([record()]);
    expect(await repository.loadRhythms()).toEqual([record()]);
    await repository.savePortfolio(userPortfolio());
    await repository.clearSource("user");
    expect(await repository.loadRhythms()).toEqual([record()]);
  });

  it("round-trips rhythms through the user JSON backup", async () => {
    const repository = createMemoryRepository({ user: userPortfolio() });
    await repository.saveRhythms([record()]);
    const backup = await createPortfolioService(repository).exportBackup();
    expect(backup.rhythms).toEqual([record()]);

    const restored = createMemoryRepository();
    await createPortfolioService(restored).importBackup(JSON.parse(JSON.stringify(backup)));
    expect(await restored.loadRhythms()).toEqual([record()]);
  });

  it("rejects a rhythm record that is not user-scoped", async () => {
    const repository = createMemoryRepository({ user: userPortfolio() });
    const backup = await createPortfolioService(repository).exportBackup();
    const invalid = {
      ...backup,
      rhythms: [{ ...record(), key: "real:022436" }],
    };
    await expect(createPortfolioService(createMemoryRepository()).importBackup(invalid)).rejects.toThrow(/节奏/);
  });

  it("rejects mismatched segment fund codes and out-of-range windows", async () => {
    const repository = createMemoryRepository({ user: userPortfolio() });
    const backup = await createPortfolioService(repository).exportBackup();
    const segment = record().segments[0];
    const mismatched = {
      ...backup,
      rhythms: [{ ...record(), segments: [{ ...segment, fundCode: "OTHER" }] }],
    };
    await expect(createPortfolioService(createMemoryRepository()).importBackup(mismatched)).rejects.toThrow(/节奏/);

    const outOfRange = {
      ...backup,
      rhythms: [{ ...record(), segments: [{ ...segment, windowDays: 99 }] }],
    };
    await expect(createPortfolioService(createMemoryRepository()).importBackup(outOfRange)).rejects.toThrow(/节奏/);
  });
});
