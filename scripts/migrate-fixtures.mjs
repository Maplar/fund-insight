import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "src/data/fixtures");
fs.mkdirSync(outDir, { recursive: true });

const COLORS = {
  "019172": "#0071E3",
  "022436": "#FF9500",
  "SYN-NDX": "#0071E3",
  "SYN-A500": "#BF5AF2",
};

function shareClassFor(name) {
  const parens = name.match(/[（(]([A-Za-z])[)）]/);
  if (parens) return parens[1].toUpperCase();
  const tail = name.match(/(?:人民币|美元|港币)\s*([A-Za-z])$/);
  return tail ? tail[1].toUpperCase() : undefined;
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : value;
}

function migrate(old, source) {
  const transactions = old.transactions.map((tx, index) => ({
    ...tx,
    id: tx.id || `${source}-${tx.fundCode}-${String(index + 1).padStart(3, "0")}`,
    note: cleanText(tx.note),
    edits: [],
    createdAt: tx.tradeDate,
    updatedAt: tx.tradeDate,
  }));

  const books = old.funds.map((fund) => {
    const ownTransactions = transactions
      .filter((tx) => tx.fundCode === fund.code)
      .sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || a.id.localeCompare(b.id));
    const ownValuations = old.valuations
      .filter((valuation) => valuation.fundCode === fund.code)
      .sort((a, b) => a.date.localeCompare(b.date));
    const platforms = [...new Set(ownTransactions.map((tx) => tx.platform))];
    const cases = old.cleaningCases.filter(
      (item) =>
        item.transaction?.fundCode === fund.code ||
        item.relatedTransactions?.some((tx) => tx.fundCode === fund.code),
    );
    const sourceLevels = [...new Set(ownTransactions.map((tx) => tx.sourceLevel))];
    return {
      code: fund.code,
      fund: {
        code: fund.code,
        name: fund.name,
        shortName: fund.shortName,
        aliases: [],
        shareClass: shareClassFor(fund.name),
        currency: "CNY",
        color: COLORS[fund.code] ?? "#3F5B8A",
        status: "active",
        platforms: platforms.length > 0 ? platforms : ["手动"],
        createdAt: ownTransactions[0]?.tradeDate ?? old.meta.asOfDate,
      },
      transactions: ownTransactions,
      valuations: ownValuations,
      plan: old.plans.find((plan) => plan.fundCode === fund.code),
      cleaningCases: cases,
      sources: sourceLevels.map((level) => ({
        id: `source-${fund.code}-${level}`,
        kind:
          level === "detail" || level === "list"
            ? "ocr"
            : level === "excel"
              ? "excel"
              : "manual",
        label: level === "excel" ? "Excel 账本" : level === "statement" ? "对账单" : "手工记录",
        platform: platforms[0],
        addedAt: ownTransactions[0]?.tradeDate ?? old.meta.asOfDate,
      })),
      batches: [],
    };
  });

  const valuationDates = books
    .map((book) => book.valuations.at(-1)?.date)
    .filter(Boolean)
    .sort();

  return {
    meta: old.meta,
    source,
    funds: books,
    conversionLinks: [],
    cleaningCases: old.cleaningCases,
    asOfDate: old.meta.asOfDate,
    valuationCutoff: valuationDates[0] ?? old.meta.asOfDate,
  };
}

for (const [file, source] of [
  ["real-portfolio.json", "real"],
  ["long-term-portfolio.json", "demo"],
]) {
  const old = JSON.parse(fs.readFileSync(path.join(root, "src/data", file), "utf8"));
  const next = migrate(old, source);
  const target = path.join(outDir, file);
  fs.writeFileSync(target, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  console.log(
    `${target}: ${next.funds.length} funds, ${next.funds.reduce((sum, book) => sum + book.transactions.length, 0)} transactions, ${next.funds.reduce((sum, book) => sum + book.valuations.length, 0)} valuations`,
  );
}
