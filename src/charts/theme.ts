export interface ChartPalette {
  ink: string;
  sheet: string;
  rule: string;
  muted: string;
  pine: string;
  audit: string;
  pencil: string;
  gain: string;
  loss: string;
  amber: string;
  fundA: string;
  fundB: string;
  fundC: string;
}

const LIGHT: ChartPalette = {
  ink: "#14161A",
  sheet: "#FFFFFF",
  rule: "#EEF0F2",
  muted: "#6B7280",
  pine: "#2563EB",
  audit: "#D92D20",
  pencil: "#6B7280",
  gain: "#D92D20",
  loss: "#0E9F6E",
  amber: "#B54708",
  fundA: "#2563EB",
  fundB: "#6B7280",
  fundC: "#0E9F6E",
};

const DARK: ChartPalette = {
  ink: "#F3F4F6",
  sheet: "#16191F",
  rule: "#262B33",
  muted: "#9CA3AF",
  pine: "#3B82F6",
  audit: "#F04438",
  pencil: "#9CA3AF",
  gain: "#F97066",
  loss: "#34D399",
  amber: "#F79009",
  fundA: "#3B82F6",
  fundB: "#9CA3AF",
  fundC: "#34D399",
};

export function getChartColors(): ChartPalette {
  if (typeof document !== "undefined" && document.documentElement.dataset.theme === "dark") {
    return DARK;
  }
  return LIGHT;
}

// Getters keep every option builder theme-aware without threading a palette through each chart.
export const CHART_COLORS: ChartPalette = new Proxy({} as ChartPalette, {
  get(_target, key: string) {
    return getChartColors()[key as keyof ChartPalette];
  },
});

export const FONT_MONO = '"IBM Plex Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
export const FONT_SANS = '"IBM Plex Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

export function baseOption() {
  return {
    animationDuration: 260,
    textStyle: { fontFamily: FONT_SANS, color: CHART_COLORS.ink, fontSize: 11 },
    grid: { left: 8, right: 14, top: 24, bottom: 8, containLabel: true },
    tooltip: {
      trigger: "axis" as const,
      backgroundColor: CHART_COLORS.sheet,
      borderColor: CHART_COLORS.rule,
      borderWidth: 1,
      padding: [8, 10],
      confine: true,
      textStyle: { color: CHART_COLORS.ink, fontSize: 11 },
      extraCssText: "box-shadow: 0 12px 32px rgba(15,23,42,0.08); border-radius: 12px;",
      axisPointer: { type: "line" as const, lineStyle: { color: CHART_COLORS.pencil, width: 1 } },
    },
    xAxis: {
      type: "category" as const,
      axisLine: { lineStyle: { color: CHART_COLORS.rule } },
      axisTick: { show: false },
      axisLabel: { color: CHART_COLORS.muted, fontSize: 9.5, fontFamily: FONT_MONO },
    },
    yAxis: {
      type: "value" as const,
      splitLine: { lineStyle: { color: CHART_COLORS.rule, opacity: 0.35 } },
      axisLabel: { color: CHART_COLORS.muted, fontSize: 9.5, fontFamily: FONT_MONO },
    },
  };
}

export function money(value: number): string {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(value);
}

export function percent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(2)}%`;
}
