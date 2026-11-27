const TAB_MAP: Record<string, string> = {
  transactions: "ledger",
  ledger: "ledger",
  snapshots: "snapshots",
  validation: "validation",
  plan: "plan",
  sources: "sources",
};

export function resolveLegacyRedirect(pathname: string, search: string): string | null {
  if (pathname !== "/" && pathname !== "/index.html" && pathname !== "") return null;
  const params = new URLSearchParams(search);
  const view = params.get("view");
  const fund = params.get("fund");
  const ocr = params.get("ocr");
  const tab = params.get("tab");

  if (!view && !fund && !ocr) return null;

  const preserved = new URLSearchParams();
  const source = params.get("source");
  const basis = params.get("basis");
  if (
    source === "user" ||
    source === "real" ||
    source === "demo" ||
    source === "blank" ||
    source === "imported"
  ) {
    preserved.set("source", source);
  }
  if (basis === "trade" || basis === "confirm") preserved.set("basis", basis);
  if (ocr === "1") preserved.set("ocr", "1");

  if (fund) {
    const query = new URLSearchParams(preserved);
    const mapped = tab ? TAB_MAP[tab] : view === "ledger" ? "ledger" : undefined;
    if (mapped) query.set("tab", mapped);
    const suffix = query.toString();
    return `/funds/${encodeURIComponent(fund)}${suffix ? `?${suffix}` : ""}`;
  }
  if (view === "dashboard" || ocr === "1" || view === "ledger") {
    const suffix = preserved.toString();
    return `/dashboard${suffix ? `?${suffix}` : ""}`;
  }
  return "/dashboard";
}
