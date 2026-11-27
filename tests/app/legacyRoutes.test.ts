import { describe, expect, it } from "vitest";
import { resolveLegacyRedirect } from "@/src/app/legacyRoutes";

describe("legacy URL redirects", () => {
  it("maps the old ledger fund URL to the fund workbench", () => {
    expect(resolveLegacyRedirect("/", "?view=ledger&fund=019172")).toBe(
      "/funds/019172?tab=ledger",
    );
  });

  it("maps the old dashboard URL", () => {
    expect(resolveLegacyRedirect("/", "?view=dashboard")).toBe("/dashboard");
  });

  it("maps an old fund-only URL", () => {
    expect(resolveLegacyRedirect("/index.html", "?fund=022436")).toBe(
      "/funds/022436",
    );
  });

  it("keeps source, basis and tab", () => {
    expect(
      resolveLegacyRedirect("/", "?view=ledger&fund=019172&tab=snapshots&source=demo&basis=confirm"),
    ).toBe("/funds/019172?source=demo&basis=confirm&tab=snapshots");
  });

  it("opens the OCR dialog on the dashboard", () => {
    expect(resolveLegacyRedirect("/", "?ocr=1")).toBe("/dashboard?ocr=1");
  });

  it("leaves real routes alone", () => {
    expect(resolveLegacyRedirect("/portfolio", "?view=ledger")).toBeNull();
    expect(resolveLegacyRedirect("/funds/019172", "")).toBeNull();
    expect(resolveLegacyRedirect("/", "")).toBeNull();
  });
});
