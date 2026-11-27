import { describe, expect, it } from "vitest";
import {
  dashboardPath,
  disciplinePath,
  fundCodeFromPath,
  fundPath,
  isDemoSource,
  ledgerSourceFromPath,
  portfolioPath,
  redirectLegacySource,
  reportPath,
} from "@/src/app/ledgerRoutes";

describe("ledger routes", () => {
  it("maps paths to user and demo sources", () => {
    expect(ledgerSourceFromPath("/")).toBe("user");
    expect(ledgerSourceFromPath("/portfolio")).toBe("user");
    expect(ledgerSourceFromPath("/dashboard")).toBe("user");
    expect(ledgerSourceFromPath("/report")).toBe("user");
    expect(ledgerSourceFromPath("/demo/real/report")).toBe("real");
    expect(ledgerSourceFromPath("/funds/019172")).toBe("user");
    expect(ledgerSourceFromPath("/demo/real")).toBe("real");
    expect(ledgerSourceFromPath("/demo/real/dashboard")).toBe("real");
    expect(ledgerSourceFromPath("/demo/real/funds/019172")).toBe("real");
    expect(ledgerSourceFromPath("/demo/sim")).toBe("demo");
    expect(isDemoSource("real")).toBe(true);
    expect(isDemoSource("demo")).toBe(true);
    expect(isDemoSource("user")).toBe(false);
  });

  it("builds source-aware paths", () => {
    expect(portfolioPath("user")).toBe("/portfolio");
    expect(portfolioPath("real")).toBe("/demo/real");
    expect(portfolioPath("demo")).toBe("/demo/sim");
    expect(disciplinePath("user")).toBe("/");
    expect(disciplinePath("real")).toBe("/demo/real");
    expect(disciplinePath("demo")).toBe("/demo/sim");
    expect(dashboardPath("user")).toBe("/dashboard");
    expect(dashboardPath("real")).toBe("/demo/real/dashboard");
    expect(dashboardPath("demo")).toBe("/demo/sim/dashboard");
    expect(reportPath("user")).toBe("/report");
    expect(reportPath("real")).toBe("/demo/real/report");
    expect(reportPath("demo")).toBe("/demo/sim/report");
    expect(fundPath("user", "019172")).toBe("/funds/019172");
    expect(fundPath("real", "019172")).toBe("/demo/real/funds/019172");
    expect(fundPath("demo", "019172")).toBe("/demo/sim/funds/019172");
    expect(fundCodeFromPath("/demo/sim/funds/019172")).toBe("019172");
    expect(fundCodeFromPath("/demo/sim")).toBeNull();
  });

  it("redirects legacy source queries without changing the ledger", () => {
    expect(redirectLegacySource("/portfolio", "?source=real&basis=confirm")).toBe(
      "/demo/real/dashboard?basis=confirm",
    );
    expect(redirectLegacySource("/dashboard", "?source=real")).toBe("/demo/real/dashboard");
    expect(redirectLegacySource("/report", "?source=real")).toBe("/demo/real/report");
    expect(redirectLegacySource("/report", "?source=real&kind=year&anchor=2026-11-21")).toBe(
      "/demo/real/report?kind=year&anchor=2026-11-21",
    );
    expect(redirectLegacySource("/funds/019172", "?source=real&tab=snapshots")).toBe(
      "/demo/real/funds/019172?tab=snapshots",
    );
    expect(redirectLegacySource("/portfolio", "?source=demo")).toBe("/demo/sim/dashboard");
    expect(redirectLegacySource("/portfolio", "?source=blank")).toBe("/portfolio");
    expect(redirectLegacySource("/funds/019172", "?source=imported")).toBe("/funds/019172");
    expect(redirectLegacySource("/portfolio", "")).toBeNull();
    expect(redirectLegacySource("/demo/real", "?source=real")).toBeNull();
  });
});
