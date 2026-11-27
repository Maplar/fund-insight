import { describe, expect, it } from "vitest";
import { createMemoryRepository } from "@/src/storage/memory";
import { createPortfolioService } from "@/src/services/portfolioService";
import { createColumnTemplate } from "@/src/importers/columnMarking";
import { createUserLedger } from "@/src/domain/portfolio";

describe("column template persistence", () => {
  it("round-trips templates through the user JSON backup", async () => {
    const repository = createMemoryRepository({ user: createUserLedger("2026-12-01") });
    const template = createColumnTemplate("a.csv", ["日期", "金额"], {
      dateColumn: "日期",
      dateRole: "trade",
      amountColumn: "金额",
    });
    await repository.saveColumnTemplate(template);
    const backup = await createPortfolioService(repository).exportBackup();
    expect(backup.columnTemplates).toEqual([template]);

    const target = createMemoryRepository({ user: createUserLedger("2026-12-01") });
    await createPortfolioService(target).importBackup(backup);
    expect(await target.loadColumnTemplates()).toEqual([template]);
  });
});
