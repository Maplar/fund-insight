import type { Channel } from "@/src/domain/types";
import type { ParsedFile, ParsedTransaction, ParsedValuation } from "./types";
import { mapStatus, num } from "./normalize";

export interface PdfTextItem {
  x: number;
  y: number;
  str: string;
}

export interface PdfTextPage {
  items: PdfTextItem[];
}

interface PdfRow {
  y: number;
  cells: { x: number; text: string }[];
}

const KNOWN_FUND_HINTS: { pattern: RegExp; code: string }[] = [
  { pattern: /中证A50|A50ETF/, code: "022436" },
  { pattern: /纳斯达克|纳指100/, code: "019172" },
];

const DATE = /^20\d{2}-\d{2}-\d{2}$/;
const DATE_START = /^20\d{2}-\d{2}-\d{2}/;
const NUMBER = /^-?\d[\d,]*(\.\d+)?$/;

function rowsOf(page: PdfTextPage): PdfRow[] {
  const sorted = [...page.items].filter((item) => item.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfRow[] = [];
  for (const item of sorted) {
    let row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= 3);
    if (!row) {
      row = { y: item.y, cells: [] };
      rows.push(row);
    }
    row.cells.push({ x: item.x, text: item.str.trim() });
  }
  return rows.sort((a, b) => b.y - a.y).map((row) => ({
    y: row.y,
    cells: row.cells.sort((a, b) => a.x - b.x),
  }));
}

function rowText(row: PdfRow): string {
  return row.cells.map((cell) => cell.text).join(" ");
}

function pageText(page: PdfTextPage): string {
  return page.items.map((item) => item.str).join(" ");
}

function findDate(rows: PdfRow[]): string | null {
  for (const row of rows) {
    const date = row.cells.find((cell) => DATE.test(cell.text));
    if (date) return date.text;
  }
  return null;
}

function hash(value: string): number {
  let result = 0;
  for (const char of value) result = (result * 31 + char.charCodeAt(0)) | 0;
  return result;
}

function canonicalFundName(name: string): string {
  const compact = name.replace(/\s+/g, "");
  if (/中证A50|A50ETF/.test(compact)) {
    const share = compact.match(/(?:ETF)?联接([A-Za-z])$/i)?.[1]?.toUpperCase() ?? "A";
    return `摩根中证A500ETF联接${share}`;
  }
  if (/纳斯达克|纳指100/.test(compact)) {
    const share = compact.match(/([A-Za-z])$/)?.[1]?.toUpperCase() ?? "A";
    return `摩根纳斯达克100人民币${share}`;
  }
  return name.trim();
}

function fundCodeFor(name: string, known: Map<string, string>): string {
  const normalized = name.replace(/\s+/g, "");
  const fromKnown = [...known.entries()].find(([key]) => normalized.includes(key.replace(/\s+/g, "")));
  if (fromKnown) return fromKnown[1];
  const hint = KNOWN_FUND_HINTS.find((item) => item.pattern.test(name));
  return hint?.code ?? `PDF-${Math.abs(hash(name)).toString(36).slice(0, 5)}`;
}

function nearbyFundName(rows: PdfRow[], row: PdfRow): string {
  const candidates = rows
    .filter((candidate) => Math.abs(candidate.y - row.y) <= 30)
    .flatMap((candidate) =>
      candidate.cells
        .filter((cell) => cell.x < 130 && !DATE_START.test(cell.text) && !NUMBER.test(cell.text))
        .filter((cell) => !/基金名称|交易日期|确认日期|结算币种|交易渠道|交易类型|成交份额|单位净值|手续费|清算金额/.test(cell.text))
        .filter((cell) => !/JPMorgan|摩根基金管理/.test(cell.text))
        .map((cell) => ({ text: cell.text, distance: Math.abs(candidate.y - row.y) })),
    );
  const prefix = candidates
    .filter((item) => /^摩根/.test(item.text))
    .sort((a, b) => a.distance - b.distance)[0]?.text;
  const suffix = candidates
    .filter((item) => !/^摩根/.test(item.text))
    .sort((a, b) => a.distance - b.distance)[0]?.text;
  return [prefix, suffix].filter(Boolean).join("").trim();
}

function holdingsFromCodeRows(rows: PdfRow[], date: string, known: Map<string, string>): ParsedValuation[] {
  const valuations: ParsedValuation[] = [];
  for (const row of rows) {
    const codeCell = row.cells.find((cell) => /^\d{6}$/.test(cell.text));
    if (!codeCell) continue;
    const numbers = row.cells.filter((cell) => cell.x > codeCell.x && NUMBER.test(cell.text)).map((cell) => num(cell.text));
    if (numbers.length < 3) continue;
    const name = canonicalFundName(nearbyFundName(rows, row));
    const code = codeCell.text;
    if (name) known.set(name.replace(/\s+/g, ""), code);
    const shares = numbers[0];
    const nav = numbers[1];
    const marketValue = numbers[2];
    if (marketValue <= 0) continue;
    valuations.push({
      fundCode: code,
      date,
      marketValue,
      shares,
      nav,
      source: "statement",
      note: "PDF 持仓表",
    });
  }
  return valuations;
}

function holdingsFromBalanceRows(rows: PdfRow[], date: string, known: Map<string, string>): ParsedValuation[] {
  const valuations: ParsedValuation[] = [];
  for (const row of rows) {
    const numbers = row.cells.filter((cell) => cell.x > 220 && NUMBER.test(cell.text)).map((cell) => num(cell.text));
    if (numbers.length < 3) continue;
    const name = canonicalFundName(nearbyFundName(rows, row));
    if (!name) continue;
    const shares = numbers[0];
    const nav = numbers[1];
    const marketValue = numbers[2];
    if (marketValue <= 0 || shares <= 0) continue;
    const code = fundCodeFor(name, known);
    known.set(name.replace(/\s+/g, ""), code);
    valuations.push({
      fundCode: code,
      date,
      marketValue,
      shares,
      nav,
      source: "statement",
      note: "PDF 余额表",
    });
  }
  return valuations;
}

function transactionType(raw: string): {
  type: ParsedTransaction["type"];
  channel: Channel;
  status: ParsedTransaction["status"];
} {
  if (raw.includes("修改分红方式") || raw.includes("非现金")) {
    return { type: "corporate_action", channel: "分红方式变更", status: "non_cash" };
  }
  if (raw.includes("定期定额") || raw.includes("定投")) {
    return { type: "buy", channel: "定投", status: "confirmed" };
  }
  if (raw.includes("赎回")) return { type: "sell", channel: "赎回", status: "confirmed" };
  if (raw.includes("快速过户")) return { type: "sell", channel: "赎回", status: "confirmed" };
  if (raw.includes("分红")) return { type: "dividend", channel: "红利", status: "confirmed" };
  if (raw.includes("转换转出")) return { type: "conversion_out", channel: "转换转出", status: "confirmed" };
  if (raw.includes("转换转入")) return { type: "conversion_in", channel: "转换转入", status: "confirmed" };
  if (raw.includes("申购") || raw.includes("买入")) return { type: "buy", channel: "申购", status: "confirmed" };
  return { type: "buy", channel: "申购", status: "confirmed" };
}

function transactionsFromRows(
  rows: PdfRow[],
  known: Map<string, string>,
): { transactions: ParsedTransaction[]; warnings: string[] } {
  const transactions: ParsedTransaction[] = [];
  const warnings: string[] = [];
  for (const row of rows) {
    const dateCell = row.cells.find((cell) => cell.x < 90 && DATE_START.test(cell.text));
    if (!dateCell) continue;
    const dateText = dateCell.text.match(DATE_START)?.[0] ?? "";
    const inlineName = dateCell.text.slice(dateText.length).trim();
    const amountCells = row.cells.filter((cell) => cell.x > 270 && NUMBER.test(cell.text));
    if (amountCells.length < 4) continue;
    const name = canonicalFundName(inlineName || nearbyFundName(rows, row));
    const raw = rowText(row);
    const mapped = transactionType(raw);
    const numbers = amountCells.map((cell) => num(cell.text));
    const shares = numbers[0];
    const nav = numbers[1];
    const fee = numbers[2] ?? 0;
    const amount = Math.abs(numbers.at(-1) ?? 0);
    const recognizedName = /^摩根/.test(name);
    const displayName = recognizedName ? name : `未识别基金（${dateText}）`;
    const code = recognizedName ? fundCodeFor(name, known) : `PDF-unknown-${Math.abs(hash(dateText + shares)).toString(36).slice(0, 5)}`;
    if (recognizedName) known.set(name.replace(/\s+/g, ""), code);
    else warnings.push(`待裁定：${dateText} 一行未识别基金名称，请在审核页分配`);
    const knownType = /定期定额|申购|赎回|分红|修改分红方式|转换|快速过户/.test(raw);
    if (!knownType) warnings.push(`待核对：${dateText} 一行交易类型未识别（原始文本见备注）`);
    const failureStatus = /失败|撤单/.test(raw) ? (raw.includes("撤单") ? "cancelled" : "failed") : null;
    if (failureStatus) warnings.push(`待核对：${dateText} 一行状态为${failureStatus === "cancelled" ? "撤单" : "失败"}，未静默按已确认处理`);
    const platform = raw.includes("招商") ? "招商银行" : "摩根资产管理";
    transactions.push({
      sourceRow: row.y,
      fundCode: code,
      fundName: displayName,
      fundNameUnrecognized: !recognizedName,
      platform,
      channel: mapped.channel,
      type: mapped.type,
      status: failureStatus ?? mapStatus(mapped.status, mapped.status),
      currency: "CNY",
      amount,
      fee,
      shares: shares || undefined,
      nav: nav || undefined,
      confirmDate: dateText,
      sourceLevel: "statement",
      dateBasis: "confirm",
      note: "PDF 对账单",
      rawTypeText: raw,
    });
  }
  return { transactions, warnings };
}

export function parsePdfPages(pages: PdfTextPage[], fileName: string): ParsedFile {
  const allText = pages.map(pageText).join(" ");
  if (allText.replace(/\s+/g, "").length < 80) {
    throw new Error("此 PDF 没有可读取的文本层；请截图后走 OCR，或手动录入。");
  }
  const transactions: ParsedTransaction[] = [];
  const valuations: ParsedValuation[] = [];
  const warnings: string[] = [];
  const known = new Map<string, string>();
  let transactionSection = false;

  for (const page of pages) {
    const rows = rowsOf(page);
    const raw = pageText(page);
    const date = findDate(rows);
    if (/交易对账单|Transaction Account|确认日期/.test(raw)) transactionSection = true;
    if (date && transactionSection) {
      const result = transactionsFromRows(rows, known);
      transactions.push(...result.transactions);
      warnings.push(...result.warnings);
    }
    if (date && /账户明细|账户余额报告|Account Balance|基金代码/.test(raw)) {
      const transactionHeader = rows.find((row) => /交易对账单|Transaction Account/.test(rowText(row)));
      const holdingRows = transactionHeader ? rows.filter((row) => row.y > transactionHeader.y) : rows;
      const site = /基金代码|Account Holding Details/.test(raw)
        ? holdingsFromCodeRows(holdingRows, date, known)
        : holdingsFromBalanceRows(holdingRows, date, known);
      valuations.push(...site);
    }
  }

  if (transactions.length === 0 && valuations.length === 0) {
    throw new Error("PDF 中没有识别到基金交易或持仓；请确认是否为摩根/招行对账单，或手动录入。");
  }
  if (transactions.length === 0) warnings.push("本 PDF 只识别到持仓估值；交易流水请用对账单或 Excel/CSV。");
  return {
    fileName,
    kind: "pdf",
    transactions,
    valuations,
    plans: [],
    warnings: [...new Set(warnings)].map((warning) => `${fileName}: ${warning}`),
  };
}

export async function parsePdfFile(file: File): Promise<ParsedFile> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerUrl = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: PdfTextPage[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items
      .filter((item): item is typeof item & { str: string; transform: number[] } => "str" in item)
      .map((item) => ({ x: Math.round(item.transform[4]), y: Math.round(item.transform[5]), str: item.str.trim() }))
      .filter((item) => Boolean(item.str));
    pages.push({ items });
  }
  return parsePdfPages(pages, file.name);
}
