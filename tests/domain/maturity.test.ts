import { describe, expect, it } from "vitest";
import { maturityOf } from "@/src/domain/maturity";

describe("annualized maturity", () => {
  it("has no band without a first buy", () => {
    expect(maturityOf(null, "2026-04-01")).toMatchObject({ band: "none", holdingDays: null });
  });

  it("marks short histories as folded XIRR", () => {
    const maturity = maturityOf("2026-01-01", "2026-03-31");
    expect(maturity.band).toBe("short");
    expect(maturity.xirrEmphasis).toBe("folded");
    expect(maturity.label).toContain("短期年化");
    expect(maturity.holdingDays).toBe(89);
  });

  it("marks one to three years as parallel with an unstable label", () => {
    const maturity = maturityOf("2024-01-01", "2026-01-01");
    expect(maturity.band).toBe("building");
    expect(maturity.xirrEmphasis).toBe("parallel");
    expect(maturity.label).toContain("年化尚未稳定");
  });

  it("marks more than three years as mature", () => {
    const maturity = maturityOf("2021-01-01", "2026-01-02");
    expect(maturity.band).toBe("mature");
    expect(maturity.xirrEmphasis).toBe("primary");
  });

  it("switches bands at the exact boundaries", () => {
    expect(maturityOf("2025-01-01", "2026-01-01").band).toBe("building");
    expect(maturityOf("2025-01-02", "2026-01-01").band).toBe("short");
    expect(maturityOf("2023-01-02", "2026-01-01").band).toBe("building");
    expect(maturityOf("2023-01-01", "2026-01-01").band).toBe("mature");
  });
});
