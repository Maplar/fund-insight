import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";

const workbookPath = process.argv[2] ?? "D:/DSH-project/招商银行复利仓位(优化版)-快照v3.xlsx";
const outputPath = path.resolve("src/data/real-portfolio.json");

const workbook = XLSX.read(fs.readFileSync(workbookPath), {
  type: "buffer",
  cellDates: false,
});
const sheetRows = (name) =>
  XLSX.utils.sheet_to_json(workbook.Sheets[name], {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  });

const pad = (value) => String(value).padStart(2, "0");

function excelDate(value) {
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return null;
    return `${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)}`;
  }
  if (typeof value === "string") {
    const match = value.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
    if (match) return `${match[1]}-${pad(Number(match[2]))}-${pad(Number(match[3]))}`;
  }
  if (value instanceof Date) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return null;
}

function num(value, fallback = 0) {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string") {
    const cleaned = value.replace(/[,，¥￥元份\s]/g, "");
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function text(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function findHeader(rows, predicate) {
  return rows.findIndex((row) => row && predicate(row));
}

const funds = [
  {
    code: "019172",
    name: "摩根纳斯达克100指数（QDII）人民币A",
    shortName: "纳指100",
    color: "#b5472f",
  },
  {
    code: "022436",
    name: "摩根中证A500ETF联接A",
    shortName: "中证A500",
    color: "#0f6b5c",
  },
];

const fundCodes = new Set(funds.map((fund) => fund.code));
const transactions = [];
const valuations = [];
const cleaningCases = [];

const ledgerSheets = Object.keys(workbook.Sheets).filter((name) => name.startsWith("流水-"));
for (const sheetName of ledgerSheets) {
  const fundCode = sheetName.replace("流水-", "");
  if (!fundCodes.has(fundCode)) continue;
  const rows = sheetRows(sheetName);
  const headerIndex = findHeader(
    rows,
    (row) => text(row[0]) === "日期" && text(row[1]) === "类型" && text(row[2]).includes("金额"),
  );
  if (headerIndex < 0) continue;

  let index = 0;
  for (let rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const tradeDate = excelDate(row[0]);
    const rawType = text(row[1]);
    if (!tradeDate || !["买入", "卖出", "估值", "跳过", "分红"].includes(rawType)) {
      if (!text(row[0])) break;
      continue;
    }
    index += 1;
    const amount = round(num(row[2]), 2);
    const shares = round(num(row[5]), 4) || undefined;
    const note = text(row[7]);
    const isMorgan = note.includes("摩根");
    const platform = isMorgan ? "摩根资产管理" : "招商银行";
    const sourceLevel = note.includes("对账单") ? "statement" : "excel";
    let type = "buy";
    let status = "confirmed";
    let channel = "申购";
    let confirmDate;
    let availableDate;
    let nav;
    let navDate;

    if (rawType === "卖出") {
      type = "sell";
      channel = "赎回";
    } else if (rawType === "估值") {
      type = "valuation";
      channel = "估值";
      nav = shares ? amount / shares : undefined;
      navDate = tradeDate;
    } else if (rawType === "跳过") {
      type = "skip";
      status = "non_cash";
      channel = "跳过";
    } else if (rawType === "分红") {
      type = "dividend";
      channel = "红利";
    } else {
      channel =
        note.includes("加仓") || note.includes("首笔") || note.includes("随手单") || amount > 15
          ? "申购"
          : "定投";
    }

    let tradeDateFinal = tradeDate;
    let noteFinal = note;

    // 已知确认日（来自招行详情页截图）
    if (fundCode === "019172" && tradeDate === "2026-10-29" && Math.abs(amount - 10) < 0.001) {
      confirmDate = "2026-11-02";
      noteFinal = "申购 10/29，确认 11/02（招行详情）";
    }
    if (fundCode === "022436" && tradeDate === "2026-10-13" && Math.abs(amount - 10) < 0.001) {
      confirmDate = "2026-10-15";
      noteFinal = "申购 10/13，确认 10/15（招行详情）";
    }
    if (fundCode === "019172" && tradeDate === "2026-09-02" && Math.abs(amount - 153.05) < 0.001) {
      tradeDateFinal = "2026-08-31";
      confirmDate = "2026-09-02";
      noteFinal = "赎回申请 8/31，确认 9/02（招行详情）";
    }
    if (fundCode === "019172" && tradeDate === "2026-07-27" && Math.abs((shares ?? 0) - 5.9) < 0.001) {
      confirmDate = "2026-07-27";
      nav = 1.6955;
      navDate = "2026-07-27";
      noteFinal = "赎回转申购转入（000857 → 019172），主账本按买入计入，见清洗案例";
    }

    // 已知确认净值（来自招行详情页截图）
    if (fundCode === "019172" && tradeDate === "2026-10-29" && Math.abs(amount - 10) < 0.001) {
      nav = 1.7311;
      navDate = "2026-11-02";
    }
    if (fundCode === "022436" && tradeDate === "2026-10-13" && Math.abs(amount - 10) < 0.001) {
      nav = 1.0769;
      navDate = "2026-10-15";
    }
    if (fundCode === "019172" && tradeDate === "2026-09-02" && Math.abs(amount - 153.05) < 0.001) {
      nav = 1.7511;
      navDate = "2026-09-02";
    }
    if (!nav && shares && (type === "buy" || type === "sell" || type === "valuation")) {
      nav = round(amount / shares, 4);
    }

    // 招行详情页显示 7/29 申购失败，而不是主动跳过
    if (fundCode === "019172" && tradeDate === "2026-07-29" && rawType === "跳过") {
      type = "buy";
      status = "failed";
      channel = "申购";
      confirmDate = "2026-07-31";
      nav = 1.6264;
      navDate = "2026-07-31";
      noteFinal = "当天投资金额超出大额投资限制（招行详情）";
    }

    const transaction = {
      id: `real-${fundCode}-${String(index).padStart(3, "0")}`,
      fundCode,
      platform,
      channel,
      type,
      status,
      currency: "CNY",
      amount,
      fee:
        fundCode === "019172" && tradeDate === "2026-09-02" && Math.abs(amount - 153.05) < 0.001
          ? 0.15
          : fundCode === "019172" && tradeDate === "2026-10-29"
            ? 0.01
            : fundCode === "022436" && tradeDate === "2026-10-13"
              ? 0.01
              : 0,
      shares,
      nav,
      navDate,
      tradeDate: tradeDateFinal,
      confirmDate,
      availableDate,
      sourceLevel,
      dateBasis: confirmDate ? "trade" : "trade",
      note: noteFinal,
      rawTypeText: rawType,
    };
    transactions.push(transaction);

    if (type === "valuation" && shares) {
      valuations.push({
        id: `real-val-${fundCode}-${tradeDate}`,
        fundCode,
        date: tradeDate,
        marketValue: amount,
        shares,
        nav: amount / shares,
        source: "excel",
        note: "招行 App 持仓金额",
      });
    }
  }
}

// 快照表：历史估值点
const snapshotRows = sheetRows("快照");
const snapshotHeader = findHeader(
  snapshotRows,
  (row) => text(row[0]) === "日期" && text(row[1]) === "代码" && text(row[2]).includes("持仓市值"),
);
if (snapshotHeader >= 0) {
  const seen = new Set(valuations.map((item) => `${item.fundCode}|${item.date}`));
  for (let index = snapshotHeader + 1; index < snapshotRows.length; index += 1) {
    const row = snapshotRows[index] ?? [];
    const date = excelDate(row[0]);
    const code = text(row[1]);
    if (!date || !fundCodes.has(code)) {
      if (!text(row[0]) && !text(row[1])) break;
      continue;
    }
    const marketValue = round(num(row[2]), 2);
    if (marketValue <= 0) continue;
    const key = `${code}|${date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const shares = round(num(row[10]), 4) || undefined;
    const nav = round(num(row[11]), 4) || (shares ? round(marketValue / shares, 4) : undefined);
    valuations.push({
      id: `real-snap-${code}-${date}`,
      fundCode: code,
      date,
      marketValue,
      shares,
      nav,
      source: "excel",
      note: "快照表",
    });
  }
}

// 交易中 / 最新动态（来自截图与列表，晚于 11/04 估值日）
transactions.push({
  id: "real-019172-pending-001",
  fundCode: "019172",
  platform: "招商银行",
  channel: "申购",
  type: "buy",
  status: "pending",
  currency: "CNY",
  amount: 10,
  fee: 0,
  tradeDate: "2026-11-06",
  confirmDate: "2026-11-10",
  availableDate: "2026-11-11",
  sourceLevel: "detail",
  dateBasis: "trade",
  note: "交易中：11/06 07:49 扣款，11/10 确认，11/11 可看盈亏",
  rawTypeText: "申购",
  rawStatusText: "交易中",
});

transactions.push({
  id: "real-019172-pending-002",
  fundCode: "019172",
  platform: "招商银行",
  channel: "定投",
  type: "buy",
  status: "pending",
  currency: "CNY",
  amount: 10,
  fee: 0,
  tradeDate: "2026-11-05",
  confirmDate: "2026-11-10",
  sourceLevel: "list",
  dateBasis: "trade",
  note: "交易中列表：周四定投 10.00，确认日按 QDII T+2 预估",
  rawTypeText: "定投",
  rawStatusText: "交易中",
});

transactions.push({
  id: "real-022436-latest-001",
  fundCode: "022436",
  platform: "招商银行",
  channel: "定投",
  type: "buy",
  status: "confirmed",
  currency: "CNY",
  amount: 21,
  fee: 0,
  tradeDate: "2026-11-05",
  confirmDate: "2026-11-06",
  sourceLevel: "list",
  dateBasis: "trade",
  note: "11/06 列表确认日 21.00；申购日按周四推定，份额待补",
  rawTypeText: "定投",
  rawStatusText: "定时定额投资成功",
});

transactions.push({
  id: "real-022436-corporate-001",
  fundCode: "022436",
  platform: "招商银行",
  channel: "分红方式变更",
  type: "corporate_action",
  status: "non_cash",
  currency: "CNY",
  amount: 0,
  fee: 0,
  tradeDate: "2026-10-12",
  sourceLevel: "list",
  dateBasis: "trade",
  note: "修改分红方式成功，非现金事件",
  rawTypeText: "红利",
  rawStatusText: "修改分红方式成功",
});

const plans = [
  {
    fundCode: "019172",
    weeklyAmount: 10,
    monthlyPlan: 40,
    dayOfWeek: 4,
    note: "每周四固定 10 元；不按均线增减。",
  },
  {
    fundCode: "022436",
    weeklyAmount: 10,
    monthlyPlan: 40,
    dayOfWeek: 4,
    note: "每周四基础 10 元；按 500 日均线偏离投 5–15 元。",
  },
];

const conversionOut = {
  id: "case-conversion-out",
  fundCode: "000857",
  platform: "摩根资产管理",
  channel: "转换转出",
  type: "conversion_out",
  status: "confirmed",
  currency: "CNY",
  amount: 10,
  fee: 0,
  shares: 10,
  nav: 1,
  tradeDate: "2026-07-22",
  confirmDate: "2026-07-22",
  sourceLevel: "detail",
  dateBasis: "trade",
  note: "转出基金 摩根天添盈E（000857）",
  rawTypeText: "赎回",
  rawStatusText: "确认成功",
};

const conversionIn = {
  id: "case-conversion-in",
  fundCode: "019172",
  platform: "摩根资产管理",
  channel: "转换转入",
  type: "conversion_in",
  status: "confirmed",
  currency: "CNY",
  amount: 10,
  fee: 0,
  shares: 5.9,
  nav: 1.6955,
  tradeDate: "2026-07-27",
  confirmDate: "2026-07-27",
  sourceLevel: "detail",
  dateBasis: "trade",
  note: "转入基金 019172；7/22 转出确认，7/27 转入确认",
  rawTypeText: "赎回转申购",
  rawStatusText: "确认成功",
};

cleaningCases.push({
  id: "case-conversion",
  kind: "conversion",
  title: "000857 → 019172 赎回转申购",
  description:
    "10.00 元从摩根天添盈E 转入纳指100，7/22 转出确认，7/27 转入确认。它不是新增外部资金；组合层不产生现金流，基金层按转出/转入分别记账。",
  expectedHandling:
    "主账本保持与 Excel 一致按买入计入；组合 XIRR 剔除转换金额，基金 XIRR 以转入金额作为该基金的现金流。",
  transaction: conversionIn,
  relatedTransactions: [conversionOut, conversionIn],
});

cleaningCases.push({
  id: "case-failed",
  kind: "failed",
  title: "2026-07-29 申购失败",
  description:
    "金额 0.00、份额 0.00、状态失败，备注「当天投资金额超出大额投资限制」。Excel 里记成「跳过」，但原始单据是失败申购。",
  expectedHandling:
    "保留记录、标记失败，不计入现金流，也不冒充主动跳过；后续对账时能解释这笔为什么没买成。",
  transaction: transactions.find(
    (tx) => tx.fundCode === "019172" && tx.tradeDate === "2026-07-29" && tx.status === "failed",
  ),
});

cleaningCases.push({
  id: "case-pending",
  kind: "pending",
  title: "2026-11-06 两笔在途",
  description:
    "019172 申购 10.00 与周四定投 10.00 都还在交易中；资金已扣，份额未确认。",
  expectedHandling:
    "单独展示在途，不计入 XIRR；确认后按申购日并入现金流，避免「钱已出去、份额没到」造成年化短暂失真。",
  transaction: transactions.find((tx) => tx.id === "real-019172-pending-001"),
});

cleaningCases.push({
  id: "case-non-cash",
  kind: "non_cash",
  title: "2026-10-12 红利 0.00",
  description:
    "列表里的「红利 0.00 修改分红方式成功」是公司行为，不是现金分红。",
  expectedHandling:
    "保留为非现金事件，不计入收益，也不当成 0 元买入。",
  transaction: transactions.find((tx) => tx.id === "real-022436-corporate-001"),
});

cleaningCases.push({
  id: "case-date",
  kind: "date",
  title: "申购日 vs 确认日",
  description:
    "10/29 申购的 10.00 元在 11/02 才确认；8/31 赎回在 9/02 确认；022436 10/13 申购在 10/15 确认。对账单/列表只给确认日，详情页才有申购日。",
  expectedHandling:
    "买入用申购日作为现金流出日，卖出用到账/确认日作为流入日；口径切换时实时展示 XIRR 差异。",
  transaction: transactions.find(
    (tx) => tx.fundCode === "019172" && tx.tradeDate === "2026-10-29" && tx.type === "buy",
  ),
});

transactions.sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || a.id.localeCompare(b.id));
valuations.sort((a, b) => a.date.localeCompare(b.date) || a.fundCode.localeCompare(b.fundCode));

const asOfDate = valuations.reduce((max, item) => (item.date > max ? item.date : max), "1970-01-01");

const portfolio = {
  meta: {
    id: "real",
    name: "我的真实账本",
    subtitle: "招商银行 App · 019172 + 022436 · 已脱敏",
    sourceLabel: "真实数据",
    masked: true,
    asOfDate,
    description:
      "来自真实定投账本的脱敏副本：59 笔纳指100买入、6 笔中证A500买入、2 笔赎回，以及 10 个历史估值点。账本里的转换、失败、在途和 0.00 红利都保留为清洗案例。",
    disclaimer:
      "仅为个人记账与收益计算，不构成投资建议。账号、合同号等敏感信息已脱敏。",
  },
  funds,
  transactions,
  valuations,
  plans,
  cleaningCases,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(portfolio, null, 2)}\n`, "utf8");

console.log(
  `Wrote ${outputPath}: ${transactions.length} transactions, ${valuations.length} valuations, ${cleaningCases.length} cleaning cases, as of ${asOfDate}.`,
);
