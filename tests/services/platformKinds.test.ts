import { describe, expect, it } from "vitest";
import { createUserLedger } from "@/src/domain";
import { createPortfolioService } from "@/src/services";
import { createMemoryRepository } from "@/src/storage/memory";

describe("platform kind persistence", () => {
  it("stores and clears a user-assigned platform type", async () => {
    const ledger = createUserLedger("2026-11-22");
    const repository = createMemoryRepository({ user: ledger });
    const service = createPortfolioService(repository);

    const assigned = await service.setPlatformKind("user", "招商银行", "agency");
    expect(assigned.platformKinds).toEqual({ 招商银行: "agency" });
    expect((await repository.getPortfolio("user"))?.platformKinds).toEqual({ 招商银行: "agency" });

    const cleared = await service.setPlatformKind("user", "招商银行", null);
    expect(cleared.platformKinds).toBeUndefined();
  });
});
