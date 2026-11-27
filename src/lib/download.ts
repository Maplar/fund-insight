import { todayISO } from "@/src/domain/date";
import { formatDate } from "@/src/domain/format";
import { DATE_BASIS_LABELS, SOURCE_LABELS, STATUS_LABELS, TYPE_LABELS } from "@/src/domain/labels";
import type { Portfolio } from "@/src/domain/types";

function escapeCsv(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function downloadPortfolioJson(portfolio: Portfolio): void {
  downloadText(
    `fund-insight-${portfolio.source}-${todayISO()}.json`,
    `${JSON.stringify(portfolio, null, 2)}\n`,
    "application/json;charset=utf-8",
  );
}

export function downloadTransactionsCsv(portfolio: Portfolio, fundCode?: string): void {
  const header = [
    "基金代码",
    "基金名称",
    "平台",
    "类型",
    "状态",
    "渠道",
    "金额",
    "费用",
    "份额",
    "净值",
    "申购日",
    "确认日",
    "到账日",
    "来源",
    "日期口径",
    "批次",
    "备注",
  ];
  const lines = [header.map(escapeCsv).join(",")];
  for (const book of portfolio.funds) {
    if (fundCode && book.code !== fundCode) continue;
    for (const tx of book.transactions) {
      lines.push(
        [
          tx.fundCode,
          book.fund.name,
          tx.platform,
          TYPE_LABELS[tx.type],
          STATUS_LABELS[tx.status],
          tx.channel,
          tx.amount,
          tx.fee,
          tx.shares ?? "",
          tx.nav ?? "",
          formatDate(tx.tradeDate),
          formatDate(tx.confirmDate),
          formatDate(tx.availableDate),
          SOURCE_LABELS[tx.sourceLevel],
          DATE_BASIS_LABELS[tx.dateBasis],
          tx.batchId ?? "",
          tx.note ?? "",
        ]
          .map(escapeCsv)
          .join(","),
      );
    }
  }
  downloadText(
    `fund-insight-${fundCode ?? portfolio.source}-${todayISO()}.csv`,
    `\uFEFF${lines.join("\r\n")}\r\n`,
    "text/csv;charset=utf-8",
  );
}
