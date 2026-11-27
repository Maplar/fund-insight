import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { computePortfolioMetrics } from "@/src/domain";
import type { ChartPoint } from "@/src/domain/fund";
import {
  allocationOption,
  drawdownOption,
  feesDividendsOption,
  fundXirrBarOption,
  investedVsValueOption,
  navVsCostOption,
  sharesOption,
} from "@/src/charts/options";

function point(date: string): ChartPoint {
  return {
    date,
    marketValue: 110,
    netInvested: 100,
    pnl: 10,
    nav: 1.1,
    drawdown: 0,
    shares: 100,
    unitCost: 1,
  };
}

describe("single valuation date charts", () => {
  it("shows data symbols so one point is visible", () => {
    const single = [point("2026-11-21")];
    const nav = navVsCostOption(single, "#000") as {
      series: { showSymbol: boolean; endLabel: { show: boolean } }[];
    };
    const value = investedVsValueOption(single) as { series: { showSymbol: boolean }[] };
    const drawdown = drawdownOption(single) as { series: { showSymbol: boolean }[] };
    const shares = sharesOption(single, "#000") as { series: { showSymbol: boolean }[] };
    expect(nav.series.every((series) => series.showSymbol)).toBe(true);
    expect(nav.series.every((series) => series.endLabel.show)).toBe(true);
    expect(value.series.every((series) => series.showSymbol)).toBe(true);
    expect(drawdown.series[0].showSymbol).toBe(true);
    expect(shares.series[0].showSymbol).toBe(true);
  });

  it("keeps lines clean when multiple valuations exist", () => {
    const many = [point("2026-11-21"), point("2026-12-01")];
    const nav = navVsCostOption(many, "#000") as { series: { showSymbol: boolean }[] };
    expect(nav.series.every((series) => series.showSymbol)).toBe(false);
  });

  it("draws cumulative fees and dividends as stepped lines with end labels", () => {
    const option = feesDividendsOption([
      {
        date: "2026-11-21",
        marketValue: 110,
        netInvested: 100,
        nav: 1.1,
        drawdown: 0,
        shares: 100,
        unitCost: 1,
        fees: 2,
        dividends: 5,
      },
    ]) as { series: { name: string; step: string; endLabel: { show: boolean } }[] };
    expect(option.series.map((series) => series.name)).toEqual(["累计费用", "累计分红"]);
    expect(option.series.every((series) => series.step === "end" && series.endLabel.show)).toBe(true);
  });
});

describe("fund XIRR comparison chart", () => {
  it("reads left to right from the best XIRR to the worst", () => {
    const option = fundXirrBarOption(computePortfolioMetrics(realPortfolio));
    const yAxis = option.yAxis as { data: string[]; inverse?: boolean };
    expect(yAxis.data).toEqual(["019172", "022436"]);
    expect(yAxis.inverse).toBe(true);

    const xAxis = option.xAxis as { inverse?: boolean; max?: number };
    expect(xAxis.inverse).toBe(true);
    expect(xAxis.max).toBe(0);

    const series = (option.series as unknown[])[0] as {
      type: string;
      data: { value: number; label: { position: string } }[];
    };
    expect(series.type).toBe("bar");
    expect(series.data[0].value).toBeCloseTo(-0.10059, 4);
    expect(series.data[1].value).toBeCloseTo(-0.375285, 4);
    expect(series.data[0].label.position).toBe("right");
  });

  it("does not draw a duplicate legend or overlay the pie with emphasis labels", () => {
    const option = allocationOption(computePortfolioMetrics(realPortfolio));
    expect((option.legend as { show?: boolean }).show).toBe(false);
    expect((option.tooltip as { show?: boolean }).show).toBe(false);
    const series = (option.series as unknown[])[0] as {
      labelLine: { show: boolean };
      emphasis: { label: { show: boolean } };
    };
    expect(series.labelLine.show).toBe(false);
    expect(series.emphasis.label.show).toBe(false);
  });
});
