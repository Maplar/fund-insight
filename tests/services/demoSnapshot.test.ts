import { describe, expect, it } from "vitest";
import {
  assertDemoWritable,
  getDemoSnapshot,
  listDemoSnapshots,
  ReadOnlyDemoError,
} from "@/src/services/demoSnapshotService";

describe("demo snapshots", () => {
  it("exposes exactly two read-only snapshots with fixed layouts", () => {
    const snapshots = listDemoSnapshots();
    expect(snapshots.map((snapshot) => snapshot.id)).toEqual(["demo-real", "demo-sim"]);

    const real = getDemoSnapshot("demo-real")!;
    expect(real.bigLedger.funds).toHaveLength(2);
    expect(real.bigLedger.funds.reduce((sum, book) => sum + book.transactions.length, 0)).toBe(79);
    expect(real.bigLedger.funds.reduce((sum, book) => sum + book.valuations.length, 0)).toBe(10);
    expect(real.layout.items).toHaveLength(6);
    expect(real.layout.locked).toBe(true);

    const sim = getDemoSnapshot("demo-sim")!;
    expect(sim.bigLedger.funds).toHaveLength(3);
    expect(sim.bigLedger.funds.map((book) => book.code)).toEqual(["SYN-NDX", "SYN-A500", "DEMO-BOND"]);
    expect(sim.bigLedger.funds.reduce((sum, book) => sum + book.transactions.length, 0)).toBe(137);
    expect(sim.bigLedger.funds.reduce((sum, book) => sum + book.valuations.length, 0)).toBe(138);
    expect(sim.layout.items).toHaveLength(6);
    expect(sim.layout.locked).toBe(true);
  });

  it("rejects every demo write with READ_ONLY_DEMO", () => {
    expect(() => assertDemoWritable()).toThrow(ReadOnlyDemoError);
    try {
      assertDemoWritable();
    } catch (error) {
      expect(error).toMatchObject({ code: "READ_ONLY_DEMO" });
    }
  });
});
