import type { EChartsOption } from "echarts";
import type {
  ChartPoint,
  DateBasisComparison,
  FundBook,
  FundCashFlowRow,
  FundMetrics,
  FundTimelinePoint,
  FundMaster,
  MonthlyInvestment,
  PortfolioMetrics,
} from "@/src/domain";
import { CHART_COLORS, FONT_MONO, baseOption, money, percent } from "./theme";

function percentAxis() {
  return {
    type: "value" as const,
    splitLine: { lineStyle: { color: CHART_COLORS.rule, opacity: 0.35 } },
    axisLabel: {
      color: CHART_COLORS.muted,
      fontSize: 9.5,
      fontFamily: FONT_MONO,
      formatter: (value: number) => `${(value * 100).toFixed(0)}%`,
    },
  };
}

interface TrendPoint {
  date: string;
  marketValue: number | null;
  netInvested: number;
  nav: number | null;
  unitCost: number | null;
  shares: number;
}

function dateLabels(points: { date: string }[]): string[] {
  return points.map((point) => point.date.slice(5));
}

function fundShortLabel(fund: FundMaster): string {
  return fund.platform ? `${fund.shortName}·${fund.platform}` : fund.shortName;
}

function fundCodeLabel(fund: FundMaster): string {
  const code = fund.fundCode ?? fund.code;
  return fund.platform ? `${code}·${fund.platform}` : code;
}

function endLabelFor(format: (value: number) => string, color: string, offset?: [number, number]) {
  return {
    show: true,
    formatter: (params: unknown) => {
      const value = (params as { value?: unknown }).value;
      return typeof value === "number" ? format(value) : "";
    },
    color,
    fontSize: 10,
    fontFamily: FONT_MONO,
    ...(offset ? { offset } : {}),
  };
}

export function navVsCostOption(points: TrendPoint[], color: string): EChartsOption {
  const base = baseOption();
  const navPoints = points.filter((point) => point.nav !== null).length;
  const costPoints = points.filter((point) => point.unitCost !== null).length;
  return {
    ...base,
    tooltip: {
      ...base.tooltip,
      valueFormatter: (value) => (typeof value === "number" ? value.toFixed(4) : "—"),
    },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: dateLabels(points) },
    yAxis: { ...base.yAxis, scale: true, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => value.toFixed(2) } },
    grid: { ...base.grid, right: 58 },
    series: [
      {
        name: "单位净值",
        type: "line",
        data: points.map((point) => point.nav),
        smooth: true,
        connectNulls: false,
        showSymbol: navPoints <= 1,
        symbolSize: 7,
        lineStyle: { color, width: 2 },
        itemStyle: { color },
        endLabel: endLabelFor((value) => value.toFixed(4), color, [0, -10]),
      },
      {
        name: "单位成本",
        type: "line",
        data: points.map((point) => point.unitCost),
        step: "end",
        connectNulls: false,
        showSymbol: costPoints <= 1,
        symbolSize: 7,
        lineStyle: { color: CHART_COLORS.audit, width: 1.5, type: "dashed" },
        itemStyle: { color: CHART_COLORS.audit },
        endLabel: endLabelFor((value) => value.toFixed(4), CHART_COLORS.audit, [0, 10]),
      },
    ],
  };
}

export function investedVsValueOption(points: TrendPoint[], color = CHART_COLORS.pine): EChartsOption {
  const base = baseOption();
  const valuePoints = points.filter((point) => point.marketValue !== null).length;
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `¥${money(value)}` : "—") },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: dateLabels(points) },
    yAxis: { ...base.yAxis, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    grid: { ...base.grid, right: 64 },
    series: [
      {
        name: "市值",
        type: "line",
        data: points.map((point) => point.marketValue),
        smooth: true,
        connectNulls: false,
        showSymbol: valuePoints <= 1,
        symbolSize: 7,
        lineStyle: { color, width: 2 },
        areaStyle: { color: color, opacity: 0.12 },
        endLabel: endLabelFor((value) => `¥${money(value)}`, color, [0, 10]),
      },
      {
        name: "累计投入",
        type: "line",
        data: points.map((point) => point.netInvested),
        step: "end",
        showSymbol: points.length <= 1,
        symbolSize: 7,
        lineStyle: { color: CHART_COLORS.pencil, width: 1.5, type: "dashed" },
        endLabel: endLabelFor((value) => `¥${money(value)}`, CHART_COLORS.pencil, [0, -10]),
      },
    ],
  };
}

export function drawdownOption(points: ChartPoint[]): EChartsOption {
  const base = baseOption();
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `${(value * 100).toFixed(2)}%` : "—") },
    xAxis: { ...base.xAxis, data: dateLabels(points) },
    yAxis: percentAxis(),
    grid: { ...base.grid, right: 56 },
    series: [
      {
        name: "回撤",
        type: "line",
        data: points.map((point) => point.drawdown),
        showSymbol: points.length <= 1,
        symbolSize: 7,
        lineStyle: { color: CHART_COLORS.audit, width: 1.5 },
        areaStyle: { color: CHART_COLORS.audit, opacity: 0.12 },
        endLabel: endLabelFor((value) => `${(value * 100).toFixed(2)}%`, CHART_COLORS.audit),
      },
    ],
  };
}

export function sharesOption(points: TrendPoint[], color: string): EChartsOption {
  const base = baseOption();
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `${money(value)} 份` : "—") },
    xAxis: { ...base.xAxis, data: dateLabels(points) },
    yAxis: { ...base.yAxis, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    grid: { ...base.grid, right: 64 },
    series: [
      {
        name: "累计份额",
        type: "line",
        data: points.map((point) => point.shares),
        step: "end",
        showSymbol: points.length <= 1,
        symbolSize: 7,
        lineStyle: { color, width: 2 },
        areaStyle: { color, opacity: 0.08 },
        endLabel: endLabelFor((value) => `${money(value)} 份`, color),
      },
    ],
  };
}

export function feesDividendsOption(points: FundTimelinePoint[]): EChartsOption {
  const base = baseOption();
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `¥${money(value)}` : "—") },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: dateLabels(points) },
    yAxis: { ...base.yAxis, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    grid: { ...base.grid, right: 64 },
    series: [
      {
        name: "累计费用",
        type: "line",
        data: points.map((point) => point.fees),
        step: "end",
        showSymbol: points.length <= 1,
        symbolSize: 7,
        lineStyle: { color: CHART_COLORS.amber, width: 2 },
        itemStyle: { color: CHART_COLORS.amber },
        endLabel: endLabelFor((value) => `¥${money(value)}`, CHART_COLORS.amber, [0, -10]),
      },
      {
        name: "累计分红",
        type: "line",
        data: points.map((point) => point.dividends),
        step: "end",
        showSymbol: points.length <= 1,
        symbolSize: 7,
        lineStyle: { color: CHART_COLORS.pine, width: 2 },
        itemStyle: { color: CHART_COLORS.pine },
        endLabel: endLabelFor((value) => `¥${money(value)}`, CHART_COLORS.pine, [0, 10]),
      },
    ],
  };
}

export function cashFlowTimelineOption(rows: FundCashFlowRow[]): EChartsOption {
  const base = baseOption();
  const data = rows.map((row) => ({
    value: row.signedCashFlow,
    itemStyle: { color: row.signedCashFlow < 0 ? CHART_COLORS.audit : CHART_COLORS.pine },
  }));
  return {
    ...base,
    tooltip: {
      ...base.tooltip,
      formatter: (params: unknown) => {
        const item = Array.isArray(params) ? params[0] : params;
        const index = (item as { dataIndex: number }).dataIndex;
        const row = rows[index];
        return row
          ? `${row.date}<br/>${row.label}<br/>现金流 ${row.signedCashFlow < 0 ? "-" : "+"}¥${money(Math.abs(row.signedCashFlow))}`
          : "";
      },
    },
    xAxis: { ...base.xAxis, data: rows.map((row) => row.date.slice(5)) },
    yAxis: { ...base.yAxis, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    series: [{ name: "现金流", type: "bar", data, barMaxWidth: 12 }],
  };
}

export function monthlyOption(monthly: MonthlyInvestment[], funds: FundBook[]): EChartsOption {
  const base = baseOption();
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `¥${money(value)}` : "—") },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: monthly.map((item) => item.month.slice(2)) },
    yAxis: { ...base.yAxis, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    series: funds.map((book) => ({
      name: fundShortLabel(book.fund),
      type: "bar" as const,
      stack: "total",
      data: monthly.map((item) => item.byFund[book.code] ?? 0),
      itemStyle: { color: book.fund.color },
      barMaxWidth: 18,
    })),
  };
}

export function allocationOption(metrics: PortfolioMetrics): EChartsOption {
  const base = baseOption();
  const data = metrics.fundMetrics
    .filter((item) => item.hasOpenPosition && item.marketValue > 0)
    .map((item) => ({ name: fundShortLabel(item.fund), value: item.marketValue, itemStyle: { color: item.fund.color } }));
  return {
    ...base,
    grid: { show: false },
    xAxis: { show: false },
    yAxis: { show: false },
    tooltip: { show: false },
    legend: { show: false },
    series: [
      {
        type: "pie",
        radius: ["42%", "68%"],
        center: ["50%", "44%"],
        avoidLabelOverlap: true,
        label: { show: false },
        labelLine: { show: false },
        emphasis: { label: { show: false }, scale: true, scaleSize: 4 },
        data,
      },
    ],
  };
}

export function fundXirrBarOption(metrics: PortfolioMetrics): EChartsOption {
  const base = baseOption();
  const rows = metrics.fundMetrics.filter((item) => item.hasOpenPosition).sort((a, b) => (b.xirr ?? -99) - (a.xirr ?? -99));
  const values = rows.map((row) => row.xirr ?? 0);
  const allNegative = values.every((value) => value <= 0);
  const minValue = Math.min(0, ...values);
  return {
    ...base,
    grid: { left: 8, right: 52, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      ...base.tooltip,
      formatter: (params: unknown) => {
        const item = Array.isArray(params) ? params[0] : params;
        const index = (item as { dataIndex: number }).dataIndex;
        const row = rows[index];
        return row
          ? `${fundCodeLabel(row.fund)} ${row.fund.shortName}<br/>XIRR ${percent(row.xirr)}<br/>市值 ¥${money(row.marketValue)}`
          : "";
      },
    },
    xAxis: {
      ...percentAxis(),
      inverse: allNegative,
      max: allNegative ? 0 : undefined,
      min: allNegative ? Number((minValue * 1.1).toFixed(4)) : undefined,
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: rows.map((row) => fundCodeLabel(row.fund)),
      axisLine: { lineStyle: { color: CHART_COLORS.rule } },
      axisTick: { show: false },
      axisLabel: {
        color: CHART_COLORS.ink,
        fontSize: 10,
        fontFamily: FONT_MONO,
      },
    },
    series: [
      {
        name: "XIRR",
        type: "bar",
        barMaxWidth: 18,
        data: rows.map((row) => {
          const rate = row.xirr ?? 0;
          return {
            value: rate,
            itemStyle: {
              color: rate >= 0 ? CHART_COLORS.gain : CHART_COLORS.loss,
            },
            label: {
              show: true,
              position: allNegative ? "right" : rate < 0 ? "left" : "right",
              fontSize: 10,
              fontFamily: FONT_MONO,
              color: CHART_COLORS.ink,
              formatter: percent(row.xirr),
            },
          };
        }),
      },
    ],
  };
}

export function dateBasisOption(comparison: DateBasisComparison): EChartsOption {
  const base = baseOption();
  const rows = [...comparison.rows, comparison.portfolioRow];
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? percent(value) : "—") },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: rows.map((row) => row.label) },
    yAxis: percentAxis(),
    series: [
      { name: "申购日", type: "bar", data: rows.map((row) => row.tradeRate), itemStyle: { color: CHART_COLORS.pine }, barMaxWidth: 14 },
      { name: "确认日", type: "bar", data: rows.map((row) => row.confirmRate), itemStyle: { color: CHART_COLORS.amber }, barMaxWidth: 14 },
    ],
  };
}

export function returnContributionOption(metrics: PortfolioMetrics): EChartsOption {
  const base = baseOption();
  const rows = metrics.fundMetrics.filter((item) => item.hasOpenPosition).sort((a, b) => a.pnl - b.pnl);
  return {
    ...base,
    grid: { left: 8, right: 58, top: 8, bottom: 8, containLabel: true },
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `¥${money(value)}` : "—") },
    xAxis: { ...percentAxis(), type: "value", axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    yAxis: {
      type: "category",
      data: rows.map((row) => fundShortLabel(row.fund)),
      axisLine: { lineStyle: { color: CHART_COLORS.rule } },
      axisTick: { show: false },
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        type: "bar",
        data: rows.map((row) => ({
          value: row.pnl,
          itemStyle: { color: row.pnl >= 0 ? CHART_COLORS.gain : CHART_COLORS.loss },
        })),
        barMaxWidth: 16,
      },
    ],
  };
}

export function assetGrowthOption(points: ChartPoint[], color = CHART_COLORS.pine): EChartsOption {
  return investedVsValueOption(points, color);
}

export function fundNavOption(points: ChartPoint[], fund: FundBook): EChartsOption {
  return navVsCostOption(points, fund.fund.color);
}

export function multiNavOption(series: { name: string; color: string; points: ChartPoint[] }[]): EChartsOption {
  const base = baseOption();
  const dates = [...new Set(series.flatMap((item) => item.points.map((point) => point.date)))].sort();
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? value.toFixed(4) : "—") },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: dates.map((date) => date.slice(5)) },
    yAxis: { ...base.yAxis, scale: true },
    series: series.map((item) => {
      const byDate = new Map(item.points.map((point) => [point.date, point.nav]));
      return {
        name: item.name,
        type: "line" as const,
        data: dates.map((date) => byDate.get(date) ?? null),
        connectNulls: true,
        showSymbol: false,
        lineStyle: { color: item.color, width: 1.5 },
      };
    }),
  };
}

export function multiSharesOption(series: { name: string; color: string; points: ChartPoint[] }[]): EChartsOption {
  const base = baseOption();
  const dates = [...new Set(series.flatMap((item) => item.points.map((point) => point.date)))].sort();
  return {
    ...base,
    tooltip: { ...base.tooltip, valueFormatter: (value) => (typeof value === "number" ? `${money(value)} 份` : "—") },
    legend: { top: 0, right: 0, textStyle: { fontSize: 10, color: CHART_COLORS.muted } },
    xAxis: { ...base.xAxis, data: dates.map((date) => date.slice(5)) },
    yAxis: { ...base.yAxis, axisLabel: { ...base.yAxis.axisLabel, formatter: (value: number) => money(value) } },
    series: series.map((item) => {
      const byDate = new Map(item.points.map((point) => [point.date, point.shares]));
      return {
        name: item.name,
        type: "line" as const,
        data: dates.map((date) => byDate.get(date) ?? null),
        connectNulls: true,
        showSymbol: false,
        lineStyle: { color: item.color, width: 1.5 },
        areaStyle: { color: item.color, opacity: 0.06 },
      };
    }),
  };
}

export function fundComparisonRows(metrics: PortfolioMetrics): {
  code: string;
  name: string;
  xirr: FundMetrics["xirr"];
  pnl: number;
  marketValue: number;
  shares: number;
  unitCost: number | null;
  maxDrawdown: number | null;
  color: string;
}[] {
  return [...metrics.fundMetrics]
    .sort((a, b) => (b.xirr ?? -99) - (a.xirr ?? -99))
    .map((item) => ({
      code: item.code,
      name: fundShortLabel(item.fund),
      xirr: item.xirr,
      pnl: item.pnl,
      marketValue: item.marketValue,
      shares: item.shares,
      unitCost: item.unitCost,
      maxDrawdown: item.maxDrawdown,
      color: item.fund.color,
    }));
}
