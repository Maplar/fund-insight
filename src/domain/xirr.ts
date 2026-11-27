import { diffDays } from "./date";

export interface CashFlow {
  date: string;
  amount: number;
}

const YEAR_DAYS = 365;

function npv(rate: number, flows: CashFlow[], startDate: string): number {
  return flows.reduce((sum, flow) => {
    const years = diffDays(startDate, flow.date) / YEAR_DAYS;
    return sum + flow.amount / Math.pow(1 + rate, years);
  }, 0);
}

function dnpv(rate: number, flows: CashFlow[], startDate: string): number {
  return flows.reduce((sum, flow) => {
    const years = diffDays(startDate, flow.date) / YEAR_DAYS;
    return sum - (years * flow.amount) / Math.pow(1 + rate, years + 1);
  }, 0);
}

/**
 * Excel-compatible XIRR: actual/365 day count, one annualized rate.
 * Returns null when the cash flows cannot produce a meaningful root.
 */
export function xirr(flows: CashFlow[]): number | null {
  const sorted = [...flows]
    .filter((flow) => Number.isFinite(flow.amount))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length < 2) return null;
  const hasNegative = sorted.some((flow) => flow.amount < 0);
  const hasPositive = sorted.some((flow) => flow.amount > 0);
  if (!hasNegative || !hasPositive) return null;

  const startDate = sorted[0].date;
  const firstAmount = sorted[0].amount;

  let rate = 0.1;
  for (let i = 0; i < 120; i += 1) {
    const value = npv(rate, sorted, startDate);
    if (Math.abs(value) < 1e-10) return rate;
    const derivative = dnpv(rate, sorted, startDate);
    if (!Number.isFinite(derivative) || Math.abs(derivative) < 1e-14) break;
    const next = rate - value / derivative;
    if (!Number.isFinite(next) || next <= -0.999999) break;
    if (Math.abs(next - rate) < 1e-12) {
      rate = next;
      return Math.abs(npv(rate, sorted, startDate)) < 1e-7 ? rate : null;
    }
    rate = next;
    if (rate > 1e6) break;
  }

  const probes = [
    -0.999999, -0.999, -0.99, -0.95, -0.9, -0.8, -0.7, -0.6, -0.5, -0.4,
    -0.3, -0.2, -0.1, 0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.5, 2, 3, 5,
    10, 25, 50, 100, 250, 500, 1_000, 10_000, 1_000_000,
  ];

  let previousRate = probes[0];
  let previousValue = npv(previousRate, sorted, startDate);
  for (let i = 1; i < probes.length; i += 1) {
    const currentRate = probes[i];
    const currentValue = npv(currentRate, sorted, startDate);
    if (Number.isFinite(previousValue) && Number.isFinite(currentValue) && previousValue * currentValue <= 0) {
      let low = previousRate;
      let high = currentRate;
      let lowValue = previousValue;
      for (let j = 0; j < 200; j += 1) {
        const mid = (low + high) / 2;
        const midValue = npv(mid, sorted, startDate);
        if (Math.abs(midValue) < 1e-9) return mid;
        if (lowValue * midValue <= 0) {
          high = mid;
        } else {
          low = mid;
          lowValue = midValue;
        }
      }
      const result = (low + high) / 2;
      return Math.abs(npv(result, sorted, startDate)) < 1e-6 ? result : null;
    }
    previousRate = currentRate;
    previousValue = currentValue;
  }

  // Guard against a degenerate single-point solution.
  if (firstAmount === 0) return null;
  return null;
}
