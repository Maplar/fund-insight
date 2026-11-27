import { addDays } from "./date";
import { CHINA_CALENDAR, hasYear, isBusinessDay, type ChinaCalendar } from "./holidays";
import type {
  CalendarPrecision,
  DateBasis,
  DateTruth,
  DateTruthOrigin,
  FundBook,
  FundCategory,
  FundMaster,
  Portfolio,
  RawDates,
  SourceLevel,
  Transaction,
  TxType,
} from "./types";

const SELL_TYPES: TxType[] = ["sell", "conversion_out"];
const CONFIRM_FIRST_TYPES: TxType[] = ["dividend", "conversion_in", "conversion_out"];
const CASH_FLOW_TYPES: TxType[] = ["buy", "sell", "dividend", "conversion_in", "conversion_out"];

const truthCache = new WeakMap<Transaction, DateTruth>();
const infoCache = new WeakMap<Transaction, Partial<Record<DateBasis, FlowDateInfo>>>();
const categoryCache = new WeakMap<FundMaster, FundCategory>();

export interface DateShift {
  date: string;
  precision: CalendarPrecision;
}

export interface RestoreRawDates {
  tradeDate?: string;
  confirmDate?: string;
  availableDate?: string;
  navDate?: string;
  sourceLevel?: SourceLevel;
}

export interface ResolveOptions {
  origin?: DateTruthOrigin;
  calendar?: ChinaCalendar;
}

export interface FlowDateInfo {
  date: string;
  inferred: boolean;
  level: DateTruth["level"];
  calendarPrecision: CalendarPrecision;
}

export interface BasisComposition {
  real: number;
  inferred: number;
  total: number;
  realPct: number;
  inferredPct: number;
}

export function shiftBusinessDays(
  date: string,
  days: number,
  calendar: ChinaCalendar = CHINA_CALENDAR,
): DateShift {
  const startYear = Number(date.slice(0, 4));
  if (days === 0) {
    return { date, precision: hasYear(startYear, calendar) ? "exact" : "weekend-only" };
  }
  let current = date;
  let remaining = Math.abs(days);
  const step = days > 0 ? 1 : -1;
  while (remaining > 0) {
    current = addDays(current, step);
    if (isBusinessDay(current, calendar)) remaining -= 1;
  }
  const endYear = Number(current.slice(0, 4));
  const precision = hasYear(startYear, calendar) && hasYear(endYear, calendar) ? "exact" : "weekend-only";
  return { date: current, precision };
}

export function fundCategory(fund: FundMaster): FundCategory {
  if (fund.category) return fund.category;
  const cached = categoryCache.get(fund);
  if (cached) return cached;
  const text = `${fund.name} ${fund.shortName} ${fund.aliases.join(" ")}`.toUpperCase();
  const category: FundCategory = /QDII|纳斯达克|标普|美元|海外|全球/.test(text)
    ? "qdii"
    : /货币|现金|理财/.test(text)
      ? "money"
      : /中证|沪深|上证|深证|创业板|科创|国证|红利|债券/.test(text)
        ? "domestic"
        : "unknown";
  categoryCache.set(fund, category);
  return category;
}

export function confirmationLag(fund: FundMaster | FundCategory): { days: 1 | 2; assumed: boolean } {
  const category = typeof fund === "string" ? fund : fundCategory(fund);
  if (category === "qdii") return { days: 2, assumed: false };
  return { days: 1, assumed: category === "unknown" };
}

function anchorOrigin(sourceLevel: SourceLevel | undefined, override?: DateTruthOrigin): DateTruthOrigin {
  return override ?? (sourceLevel === "manual" ? "user-marked" : "document");
}

export function resolveDateTruth(
  raw: RestoreRawDates,
  fund: FundMaster | FundCategory = "unknown",
  options: ResolveOptions = {},
): DateTruth {
  const category = typeof fund === "string" ? fund : fundCategory(fund);
  const calendar = options.calendar ?? CHINA_CALENDAR;
  const origin = anchorOrigin(raw.sourceLevel, options.origin);
  const tradeDate = raw.tradeDate;
  const confirmDate = raw.confirmDate;

  if (tradeDate && confirmDate) {
    return {
      level: "L1",
      anchor: tradeDate,
      anchorKind: "trade",
      origin,
      tradeDate,
      confirmDate,
      inferredFields: [],
      calendarPrecision: "exact",
    };
  }

  if (tradeDate) {
    const shifted = shiftBusinessDays(tradeDate, confirmationLag(category).days, calendar);
    return {
      level: "L2",
      anchor: tradeDate,
      anchorKind: "trade",
      origin,
      tradeDate,
      confirmDate: shifted.date,
      inferredFields: ["confirmDate"],
      calendarPrecision: shifted.precision,
    };
  }

  if (confirmDate) {
    return {
      level: "L3",
      anchor: confirmDate,
      anchorKind: "confirm",
      origin,
      confirmDate,
      inferredFields: [],
      calendarPrecision: "exact",
    };
  }

  throw new Error("交易缺少交易/确认日期，无法建立日期真相");
}

export function rawDatesOf(tx: Transaction): RawDates {
  if (tx.rawDates) return { ...tx.rawDates };
  const raw: RawDates = {};
  if (tx.tradeDate) raw.tradeDate = tx.tradeDate;
  if (tx.confirmDate) raw.confirmDate = tx.confirmDate;
  if (tx.availableDate) raw.availableDate = tx.availableDate;
  if (tx.navDate) raw.navDate = tx.navDate;
  return raw;
}

export function ensureDateTruth(tx: Transaction, fund: FundMaster): Transaction {
  if (tx.dateTruth) return tx;
  return {
    ...tx,
    dateTruth: resolveDateTruth(
      { ...rawDatesOf(tx), sourceLevel: tx.sourceLevel },
      fund,
    ),
  };
}

export function transactionAnchor(tx: Transaction): string {
  return tx.dateTruth?.anchor ?? tx.tradeDate ?? tx.confirmDate ?? tx.availableDate ?? tx.navDate ?? "";
}

export function flowDateInfo(tx: Transaction, basis: DateBasis, fund: FundMaster): FlowDateInfo {
  const cached = infoCache.get(tx)?.[basis];
  if (cached) return cached;
  const truth = tx.dateTruth ?? truthCache.get(tx) ?? resolveDateTruth(
    { ...rawDatesOf(tx), sourceLevel: tx.sourceLevel },
    fund,
  );
  if (!tx.dateTruth) truthCache.set(tx, truth);
  const remember = (info: FlowDateInfo): FlowDateInfo => {
    const entry = infoCache.get(tx) ?? {};
    entry[basis] = info;
    infoCache.set(tx, entry);
    return info;
  };
  const lag = confirmationLag(fund).days;
  const exact = (date: string, inferred: boolean): FlowDateInfo => ({
    date,
    inferred,
    level: truth.level,
    calendarPrecision: truth.calendarPrecision ?? "exact",
  });

  // 卖出/分红/转换沿用既有到账日优先规则；真实账本的 XIRR 真值依赖该规则。
  if (SELL_TYPES.includes(tx.type) || CONFIRM_FIRST_TYPES.includes(tx.type)) {
    if (tx.availableDate) {
      return remember({ date: tx.availableDate, inferred: false, level: truth.level, calendarPrecision: "exact" });
    }
    if (truth.level === "L3" && truth.confirmDate) {
      if (basis === "confirm") {
        return remember({ date: truth.confirmDate, inferred: false, level: truth.level, calendarPrecision: "exact" });
      }
      const shifted = shiftBusinessDays(truth.confirmDate, -lag);
      return remember({ date: shifted.date, inferred: true, level: truth.level, calendarPrecision: shifted.precision });
    }
    if (tx.confirmDate) {
      if (basis === "trade" && truth.anchorKind === "confirm") {
        const shifted = shiftBusinessDays(tx.confirmDate, -lag);
        return remember({ date: shifted.date, inferred: true, level: truth.level, calendarPrecision: shifted.precision });
      }
      return remember({ date: tx.confirmDate, inferred: false, level: truth.level, calendarPrecision: "exact" });
    }
    if (basis === "trade" && truth.tradeDate) {
      return remember({ date: truth.tradeDate, inferred: false, level: truth.level, calendarPrecision: "exact" });
    }
    if (basis === "confirm" && truth.confirmDate) {
      return remember({ date: truth.confirmDate, inferred: true, level: truth.level, calendarPrecision: truth.calendarPrecision ?? "exact" });
    }
    if (truth.tradeDate) {
      return remember({ date: truth.tradeDate, inferred: false, level: truth.level, calendarPrecision: "exact" });
    }
  }

  if (basis === "confirm") {
    if (truth.confirmDate) {
      return remember(exact(truth.confirmDate, truth.inferredFields.includes("confirmDate")));
    }
    if (truth.tradeDate) {
      const shifted = shiftBusinessDays(truth.tradeDate, lag);
      return remember({ date: shifted.date, inferred: true, level: truth.level, calendarPrecision: shifted.precision });
    }
  }

  if (truth.tradeDate) {
    return remember(exact(truth.tradeDate, truth.inferredFields.includes("tradeDate")));
  }
  if (truth.confirmDate) {
    const shifted = shiftBusinessDays(truth.confirmDate, -lag);
    return remember({
      date: shifted.date,
      inferred: truth.level === "L3" || truth.inferredFields.includes("tradeDate"),
      level: truth.level,
      calendarPrecision: shifted.precision,
    });
  }
  throw new Error("交易日期真相不完整");
}

export function flowIsInferred(tx: Transaction, basis: DateBasis, fund: FundMaster): boolean {
  return flowDateInfo(tx, basis, fund).inferred;
}

export function compositionFromFlags(flags: boolean[]): BasisComposition {
  const total = flags.length;
  const inferred = flags.filter(Boolean).length;
  const real = total - inferred;
  return {
    real,
    inferred,
    total,
    realPct: total > 0 ? real / total : 0,
    inferredPct: total > 0 ? inferred / total : 0,
  };
}

export function basisComposition(
  book: FundBook,
  basis: DateBasis,
  cutoff?: string,
): BasisComposition {
  const flags = book.transactions
    .filter((tx) => tx.status === "confirmed" && CASH_FLOW_TYPES.includes(tx.type) && tx.amount > 0)
    .filter((tx) => !cutoff || flowDateInfo(tx, basis, book.fund).date <= cutoff)
    .map((tx) => flowIsInferred(tx, basis, book.fund));
  return compositionFromFlags(flags);
}

export function primaryBasis(trade: BasisComposition, confirm: BasisComposition): DateBasis {
  return trade.realPct > confirm.realPct ? "trade" : "confirm";
}

export function migratePortfolioDates(portfolio: Portfolio): Portfolio {
  let changed = false;
  const funds = portfolio.funds.map((book) => {
    let bookChanged = false;
    const transactions = book.transactions.map((tx) => {
      const raw = tx.rawDates ?? rawDatesOf(tx);
      if (!raw.tradeDate && !raw.confirmDate) return tx;
      let next = tx;
      if (!tx.rawDates) {
        next = { ...next, rawDates: raw };
        bookChanged = true;
      }
      if (!tx.dateTruth) {
        next = {
          ...next,
          dateTruth: resolveDateTruth({ ...raw, sourceLevel: tx.sourceLevel }, book.fund),
        };
        bookChanged = true;
      }
      return next;
    });
    if (!bookChanged) return book;
    changed = true;
    return { ...book, transactions };
  });
  return changed ? { ...portfolio, funds } : portfolio;
}
