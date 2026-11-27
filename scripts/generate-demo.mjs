import fs from "node:fs";
import path from "node:path";

const DAY_MS = 86_400_000;
const outputPath = path.resolve("src/data/fixtures/long-term-portfolio.json");
const startDate = "2023-01-03";
const endDate = "2026-10-30";

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function makeNormal(random) {
  let spare = null;
  return () => {
    if (spare !== null) {
      const value = spare;
      spare = null;
      return value;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = random();
    while (v === 0) v = random();
    const magnitude = Math.sqrt(-2 * Math.log(u));
    spare = magnitude * Math.sin(2 * Math.PI * v);
    return magnitude * Math.cos(2 * Math.PI * v);
  };
}

const iso = (date) => date.toISOString().slice(0, 10);
const parse = (value) => new Date(`${value}T00:00:00Z`);
const addDays = (value, days) => iso(new Date(parse(value).getTime() + days * DAY_MS));
const pad = (value) => String(value).padStart(2, "0");
const round = (value, digits) => Number(value.toFixed(digits));

function isWeekend(value) {
  const day = parse(value).getUTCDay();
  return day === 0 || day === 6;
}

function nextBusinessDay(value, offset = 1) {
  let cursor = addDays(value, offset);
  while (isWeekend(cursor)) cursor = addDays(cursor, 1);
  return cursor;
}

function lastTradingDay(year, month) {
  let date = new Date(Date.UTC(year, month, 0));
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date = new Date(date.getTime() - DAY_MS);
  }
  return iso(date);
}

const fundDefs = [
  {
    code: "SYN-NDX",
    name: "纳斯达克100（合成示例）",
    shortName: "纳指100（示例）",
    category: "qdii",
    color: "#3F5B8A",
    seed: 20261106,
    annualMu: 0.12,
    annualSigma: 0.22,
    drawdownMu: -0.38,
    amount: 400,
    anchorDay: 5,
    startMonth: "2023-01",
    changeMonth: "2025-06",
    changedAmount: 600,
    changedAnchorDay: 20,
    skips: new Set(["2024-01", "2026-08"]),
    earlyMakeup: new Set(["2026-09"]),
  },
  {
    code: "SYN-A500",
    name: "中证A500（合成示例）",
    shortName: "中证A500（示例）",
    category: "domestic",
    color: "#A66A1F",
    seed: 20261107,
    annualMu: 0.07,
    annualSigma: 0.2,
    drawdownMu: -0.3,
    amount: 300,
    anchorDay: 10,
    startMonth: "2023-01",
    changeMonth: null,
    changedAmount: null,
    changedAnchorDay: null,
    skips: new Set(),
    earlyMakeup: new Set(),
  },
  {
    code: "DEMO-BOND",
    name: "稳健债券（合成示例）",
    shortName: "稳健债券（示例）",
    category: "domestic",
    color: "#7A4468",
    seed: 20261108,
    annualMu: 0.03,
    annualSigma: 0.02,
    drawdownMu: null,
    amount: 200,
    anchorDay: 15,
    startMonth: "2023-01",
    changeMonth: null,
    changedAmount: null,
    changedAnchorDay: null,
    skips: new Set(),
    earlyMakeup: new Set(),
  },
];

const drawdownStart = "2025-01-15";
const drawdownEnd = "2025-04-30";

function buildNavPath(fund) {
  const random = mulberry32(fund.seed);
  const normal = makeNormal(random);
  const navs = new Map();
  let nav = 1;
  let date = parse(startDate);
  const end = parse(endDate);
  while (date <= end) {
    const key = iso(date);
    if (!isWeekend(key)) {
      if (navs.size > 0) {
        const inDrawdown = fund.drawdownMu !== null && key >= drawdownStart && key <= drawdownEnd;
        const mu = inDrawdown ? fund.drawdownMu : fund.annualMu;
        const shock = fund.annualSigma * Math.sqrt(1 / 252) * normal();
        nav *= Math.exp((mu - 0.5 * fund.annualSigma * fund.annualSigma) / 252 + shock);
        nav = Math.max(0.2, nav);
      }
      navs.set(key, round(nav, 6));
    }
    date = new Date(date.getTime() + DAY_MS);
  }
  return navs;
}

const paths = new Map(fundDefs.map((fund) => [fund.code, buildNavPath(fund)]));

function navOn(code, date) {
  const path = paths.get(code);
  if (path.has(date)) return path.get(date);
  let cursor = date;
  for (let index = 0; index < 10; index += 1) {
    cursor = addDays(cursor, -1);
    if (path.has(cursor)) return path.get(cursor);
  }
  return 1;
}

let transactionSequence = 0;
const transactions = [];

function addBuy(fund, date, amount) {
  const nav = navOn(fund.code, date);
  const confirmDate = nextBusinessDay(date, fund.category === "qdii" ? 2 : 1);
  transactionSequence += 1;
  transactions.push({
    id: `demo-${String(transactionSequence).padStart(4, "0")}`,
    fundCode: fund.code,
    platform: "手动",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount,
    fee: 0,
    shares: round(amount / nav, 4),
    nav: round(nav, 4),
    navDate: date,
    tradeDate: date,
    confirmDate,
    rawDates: { tradeDate: date, confirmDate },
    sourceLevel: "manual",
    dateBasis: "trade",
    note: "月度买入（手动）",
    createdAt: date,
    updatedAt: date,
  });
}

function monthDate(month, day) {
  return `${month}-${pad(day)}`;
}

function monthlyMonths() {
  const result = [];
  let [year, month] = [2023, 1];
  while (year < 2026 || (year === 2026 && month <= 10)) {
    result.push(`${year}-${pad(month)}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}

for (const month of monthlyMonths()) {
  for (const fund of fundDefs) {
    if (month < fund.startMonth) continue;
    if (fund.skips.has(month)) continue;
    const changed = fund.changeMonth !== null && month >= fund.changeMonth;
    const anchorDay = changed ? fund.changedAnchorDay : fund.anchorDay;
    const amount = changed ? fund.changedAmount : fund.amount;
    const day = fund.earlyMakeup.has(month) ? 3 : anchorDay;
    let tradeDate = monthDate(month, day);
    while (isWeekend(tradeDate)) tradeDate = addDays(tradeDate, 1);
    addBuy(fund, tradeDate, amount);
  }
}

// 一笔在途买入，用于演示“已发生但未确认”的边界。
transactionSequence += 1;
transactions.push({
  id: `demo-${String(transactionSequence).padStart(4, "0")}`,
  fundCode: "SYN-NDX",
  platform: "手动",
  channel: "申购",
  type: "buy",
  status: "pending",
  currency: "CNY",
  amount: 600,
  fee: 0,
  tradeDate: "2026-11-05",
  confirmDate: "2026-11-06",
  rawDates: { tradeDate: "2026-11-05", confirmDate: "2026-11-06" },
  sourceLevel: "manual",
  dateBasis: "trade",
  note: "在途买入（合成示例）",
});

transactions.sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || a.id.localeCompare(b.id));

function cumulativeShares(code, cutoff) {
  return transactions.reduce((sum, tx) => {
    if (tx.fundCode !== code || tx.status !== "confirmed") return sum;
    if (tx.tradeDate > cutoff) return sum;
    if ((tx.type === "buy" || tx.type === "conversion_in") && tx.shares) return sum + tx.shares;
    if ((tx.type === "sell" || tx.type === "conversion_out") && tx.shares) return sum - tx.shares;
    return sum;
  }, 0);
}

const valuations = [];
for (const month of monthlyMonths()) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = lastTradingDay(year, monthNumber);
  for (const fund of fundDefs) {
    const shares = cumulativeShares(fund.code, date);
    if (shares <= 0) continue;
    const nav = navOn(fund.code, date);
    valuations.push({
      id: `demo-val-${fund.code}-${date}`,
      fundCode: fund.code,
      date,
      marketValue: round(shares * nav, 2),
      shares: round(shares, 4),
      nav: round(nav, 4),
      source: "manual",
      note: "月末估值（合成）",
    });
  }
}

valuations.sort((a, b) => a.date.localeCompare(b.date) || a.fundCode.localeCompare(b.fundCode));
const asOfDate = valuations.reduce((max, item) => (item.date > max ? item.date : max), "1970-01-01");

const funds = fundDefs.map((fund) => ({
  code: fund.code,
  fund: {
    code: fund.code,
    name: fund.name,
    shortName: fund.shortName,
    aliases: [],
    currency: "CNY",
    color: fund.color,
    status: "active",
    platforms: ["手动"],
    createdAt: "2023-01-05",
    category: fund.category,
    note: "合成示例；仅用于展示纪律与期间报告。",
  },
  transactions: transactions.filter((tx) => tx.fundCode === fund.code),
  valuations: valuations.filter((item) => item.fundCode === fund.code),
  cleaningCases: [],
  sources: [
    {
      id: `source-${fund.code}-manual`,
      kind: "manual",
      label: "合成录入",
      platform: "手动",
      addedAt: "2023-01-05",
    },
  ],
  batches: [],
}));

const portfolio = {
  meta: {
    id: "demo",
    name: "长期定投示例",
    subtitle: "3 年 · 月定投 · 三只基金（合成数据）",
    sourceLabel: "合成示例",
    masked: false,
    asOfDate,
    description:
      "一套合成的多年月定投数据：主基金有固定锚点、跳过与次月补投、下跌期继续买入和一次节奏变更；另含中证A500与债券基金，用于展示长期纪律、成本摊薄和成熟年化。所有数据均为合成示例，不代表真实收益。",
    disclaimer:
      "合成示例数据，仅用于展示产品能力，不代表任何真实基金或真实收益，不构成投资建议。",
  },
  source: "demo",
  ledgerId: "demo",
  funds,
  conversionLinks: [],
  cleaningCases: [],
  asOfDate,
  valuationCutoff: asOfDate,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(portfolio, null, 2)}\n`, "utf8");
console.log(
  `Wrote ${outputPath}: ${funds.length} funds, ${transactions.length} transactions, ${valuations.length} valuations, as of ${asOfDate}.`,
);
