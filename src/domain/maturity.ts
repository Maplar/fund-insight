import { diffDays } from "./date";

export type MaturityBand = "none" | "short" | "building" | "mature";
export type XirrEmphasis = "hidden" | "folded" | "parallel" | "primary";

export interface Maturity {
  band: MaturityBand;
  holdingDays: number | null;
  label: string;
  xirrEmphasis: XirrEmphasis;
}

export function maturityOf(firstBuyDate: string | null | undefined, asOf: string): Maturity {
  if (!firstBuyDate) {
    return { band: "none", holdingDays: null, label: "无投入", xirrEmphasis: "hidden" };
  }
  const holdingDays = diffDays(firstBuyDate, asOf);
  if (holdingDays < 0) {
    return { band: "none", holdingDays: null, label: "无投入", xirrEmphasis: "hidden" };
  }
  if (holdingDays < 365) {
    return {
      band: "short",
      holdingDays,
      label: "短期年化，失真风险高，仅供参考",
      xirrEmphasis: "folded",
    };
  }
  if (holdingDays <= 1095) {
    return {
      band: "building",
      holdingDays,
      label: "年化尚未稳定",
      xirrEmphasis: "parallel",
    };
  }
  return {
    band: "mature",
    holdingDays,
    label: "长期年化",
    xirrEmphasis: "primary",
  };
}
