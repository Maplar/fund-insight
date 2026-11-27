import type { PortfolioSource } from "@/src/domain/types";

export function isDemoSource(source: PortfolioSource): boolean {
  return source === "real" || source === "demo";
}

export function ledgerSourceFromPath(pathname: string): PortfolioSource {
  if (pathname.startsWith("/demo/sim")) return "demo";
  if (pathname.startsWith("/demo/real")) return "real";
  return "user";
}

export function portfolioPath(source: PortfolioSource): string {
  if (source === "real") return "/demo/real";
  if (source === "demo") return "/demo/sim";
  return "/portfolio";
}

export function disciplinePath(source: PortfolioSource): string {
  if (source === "real") return "/demo/real";
  if (source === "demo") return "/demo/sim";
  return "/";
}

export function dashboardPath(source: PortfolioSource): string {
  if (source === "real") return "/demo/real/dashboard";
  if (source === "demo") return "/demo/sim/dashboard";
  return "/dashboard";
}

export function reportPath(source: PortfolioSource): string {
  if (source === "real") return "/demo/real/report";
  if (source === "demo") return "/demo/sim/report";
  return "/report";
}

export function fundPath(source: PortfolioSource, code: string): string {
  const encoded = encodeURIComponent(code);
  if (source === "real") return `/demo/real/funds/${encoded}`;
  if (source === "demo") return `/demo/sim/funds/${encoded}`;
  return `/funds/${encoded}`;
}

export function fundCodeFromPath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  const index = parts.indexOf("funds");
  if (index < 0 || index + 1 >= parts.length) return null;
  return decodeURIComponent(parts[index + 1]);
}

export function redirectLegacySource(pathname: string, search: string): string | null {
  const params = new URLSearchParams(search);
  const source = params.get("source");
  if (!source) return null;

  if (source === "real" || source === "demo") {
    if (pathname.startsWith("/demo/")) return null;
    const code = fundCodeFromPath(pathname);
    const wantsDashboard = pathname === "/portfolio" || pathname === "/dashboard" || pathname.endsWith("/dashboard");
    const wantsReport = pathname.endsWith("/report");
    const base = code
      ? fundPath(source, code)
      : wantsReport
        ? reportPath(source)
        : wantsDashboard
          ? dashboardPath(source)
          : disciplinePath(source);
    const next = new URLSearchParams();
    const tab = params.get("tab");
    const basis = params.get("basis");
    if (tab) next.set("tab", tab);
    if (basis) next.set("basis", basis);
    if (wantsReport) {
      for (const key of ["kind", "anchor", "from", "to"]) {
        const value = params.get(key);
        if (value) next.set(key, value);
      }
    }
    const suffix = next.toString();
    return `${base}${suffix ? `?${suffix}` : ""}`;
  }

  if (source === "blank" || source === "imported" || source === "user") {
    const next = new URLSearchParams(params);
    next.delete("source");
    const suffix = next.toString();
    return `${pathname}${suffix ? `?${suffix}` : ""}`;
  }

  return null;
}
