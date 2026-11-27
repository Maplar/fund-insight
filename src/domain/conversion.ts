import { diffDays } from "./date";
import { transactionAnchor } from "./dateTruth";
import type { ConversionLink, FundBook, Transaction } from "./types";

const AMOUNT_TOLERANCE = 0.01;
const MAX_PAIRING_DAYS = 10;

function conversionsOfType(books: FundBook[], type: Transaction["type"]): Transaction[] {
  return books
    .flatMap((book) => book.transactions)
    .filter((tx) => tx.type === type && tx.status === "confirmed");
}

export function pairConversions(books: FundBook[]): ConversionLink[] {
  const outs = conversionsOfType(books, "conversion_out");
  const ins = conversionsOfType(books, "conversion_in");
  const links: ConversionLink[] = [];
  const usedOut = new Set<string>();
  const usedIn = new Set<string>();

  for (const outTx of outs) {
    if (!outTx.conversionGroupId) continue;
    const match = ins.find(
      (inTx) =>
        !usedIn.has(inTx.id) &&
        inTx.conversionGroupId === outTx.conversionGroupId &&
        inTx.fundCode !== outTx.fundCode,
    );
    if (!match) continue;
    usedOut.add(outTx.id);
    usedIn.add(match.id);
    links.push(buildLink(outTx, match));
  }

  for (const outTx of outs) {
    if (usedOut.has(outTx.id)) continue;
    const match = ins.find((inTx) => {
      if (usedIn.has(inTx.id) || inTx.fundCode === outTx.fundCode) return false;
      if (Math.abs(inTx.amount - outTx.amount) > AMOUNT_TOLERANCE) return false;
      return Math.abs(diffDays(transactionAnchor(outTx), transactionAnchor(inTx))) <= MAX_PAIRING_DAYS;
    });
    if (!match) continue;
    usedOut.add(outTx.id);
    usedIn.add(match.id);
    links.push(buildLink(outTx, match));
  }

  for (const outTx of outs) {
    if (usedOut.has(outTx.id) || !outTx.conversionGroupId) continue;
    links.push({
      id: `conversion-unmatched-${outTx.id}`,
      outTransactionId: outTx.id,
      inTransactionId: "",
      outFundCode: outTx.fundCode,
      inFundCode: "",
      amount: outTx.amount,
      date: transactionAnchor(outTx),
      status: "unmatched",
      note: "只有转出，没有匹配到转入记录",
    });
  }
  for (const inTx of ins) {
    if (usedIn.has(inTx.id) || !inTx.conversionGroupId) continue;
    links.push({
      id: `conversion-unmatched-${inTx.id}`,
      outTransactionId: "",
      inTransactionId: inTx.id,
      outFundCode: "",
      inFundCode: inTx.fundCode,
      amount: inTx.amount,
      date: transactionAnchor(inTx),
      status: "unmatched",
      note: "只有转入，没有匹配到转出记录",
    });
  }

  return links;
}

function buildLink(outTx: Transaction, inTx: Transaction): ConversionLink {
  return {
    id: `conversion-${outTx.id}-${inTx.id}`,
    outTransactionId: outTx.id,
    inTransactionId: inTx.id,
    outFundCode: outTx.fundCode,
    inFundCode: inTx.fundCode,
    amount: Math.min(outTx.amount, inTx.amount),
    date: inTx.dateTruth?.confirmDate ?? inTx.confirmDate ?? transactionAnchor(inTx),
    status: "matched",
    note: "内部转换：组合层抵消，基金层分别计入转出/转入",
  };
}

export function conversionPartner(
  links: ConversionLink[],
  transactionId: string,
): ConversionLink | undefined {
  return links.find(
    (link) =>
      link.status === "matched" &&
      (link.outTransactionId === transactionId || link.inTransactionId === transactionId),
  );
}
