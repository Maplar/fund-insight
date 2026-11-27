import { describe, expect, it } from "vitest";
import { createUserLedger } from "@/src/domain";

describe("single user big ledger", () => {
  it("creates the only user ledger with stable identity", () => {
    const ledger = createUserLedger("2026-11-15");
    expect(ledger.source).toBe("user");
    expect(ledger.meta.id).toBe("user");
    expect(ledger.meta.name).toBe("我的大账本");
    expect(ledger.funds).toEqual([]);
    expect(ledger.conversionLinks).toEqual([]);
    expect(ledger.cleaningCases).toEqual([]);
    expect(ledger.asOfDate).toBe("2026-11-15");
    expect(ledger.valuationCutoff).toBe("2026-11-15");
  });
});
