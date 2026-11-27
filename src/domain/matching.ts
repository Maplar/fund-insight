import { todayISO } from "./date";
import type { Currency, FundMaster, Platform } from "./types";

export const FUND_COLORS = [
  "#0071E3",
  "#FF9500",
  "#BF5AF2",
  "#30B0C7",
  "#A2845E",
  "#5E5CE6",
  "#64D2FF",
  "#FF9F0A",
];

export type FundMatchMethod = "code" | "alias" | "name" | "short-name" | "similar" | "none";

export interface FundMatch {
  code: string | null;
  method: FundMatchMethod;
  master?: FundMaster;
}

export interface FundMatchInput {
  code?: string;
  name?: string;
  text?: string;
}

export function compactFundText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s_\-()（）·【】\[\]、,，。.:：%％]/g, "")
    .trim();
}

function bigrams(value: string): Set<string> {
  const set = new Set<string>();
  for (let index = 0; index < value.length - 1; index += 1) {
    set.add(value.slice(index, index + 2));
  }
  return set;
}

function similarity(left: string, right: string): number {
  if (!left || !right) return 0;
  if (left === right) return 1;
  const a = bigrams(left);
  const b = bigrams(right);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return (shared * 2) / (a.size + b.size);
}

function exactMatch(value: string, masters: FundMaster[], method: FundMatchMethod): FundMatch | null {
  const compact = compactFundText(value);
  if (!compact) return null;
  const found =
    masters.find((master) => master.code === value.trim()) ??
    masters.find((master) => compactFundText(master.code) === compact) ??
    masters.find((master) => master.aliases.some((alias) => compactFundText(alias) === compact)) ??
    masters.find((master) => compactFundText(master.name) === compact) ??
    masters.find((master) => compactFundText(master.shortName) === compact);
  return found ? { code: found.code, method, master: found } : null;
}

export function matchFund(input: FundMatchInput, masters: FundMaster[]): FundMatch {
  const candidates = [input.code, input.name].filter((value): value is string => Boolean(value?.trim()));
  for (const candidate of candidates) {
    const direct = exactMatch(candidate, masters, candidate === input.code ? "code" : "name");
    if (direct) return direct;
  }

  const haystack = compactFundText(
    [input.text, input.code, input.name].filter(Boolean).join(" "),
  );
  if (haystack) {
    const codeHit = masters.find((master) => master.code && haystack.includes(compactFundText(master.code)));
    if (codeHit) return { code: codeHit.code, method: "code", master: codeHit };

    const aliasHit = masters.find((master) =>
      master.aliases.some((alias) => compactFundText(alias) && haystack.includes(compactFundText(alias))),
    );
    if (aliasHit) return { code: aliasHit.code, method: "alias", master: aliasHit };

    const nameHit = masters.find(
      (master) => compactFundText(master.name) && haystack.includes(compactFundText(master.name)),
    );
    if (nameHit) return { code: nameHit.code, method: "name", master: nameHit };

    const shortHit = masters.find(
      (master) => compactFundText(master.shortName) && haystack.includes(compactFundText(master.shortName)),
    );
    if (shortHit) return { code: shortHit.code, method: "short-name", master: shortHit };

    let best: { master: FundMaster; score: number } | null = null;
    const chunks = (input.text ?? "")
      .split(/\r?\n|[。;；|]/)
      .map((chunk) => compactFundText(chunk))
      .filter((chunk) => chunk.length >= 3);
    for (const master of masters) {
      const targets = [master.name, master.shortName, ...master.aliases]
        .map((value) => compactFundText(value))
        .filter(Boolean);
      for (const chunk of chunks) {
        for (const target of targets) {
          let score = similarity(chunk, target);
          if (chunk.includes(target) || target.includes(chunk)) score = Math.max(score, 0.8);
          if (score >= 0.55 && (!best || score > best.score)) best = { master, score };
        }
      }
    }
    if (best) return { code: best.master.code, method: "similar", master: best.master };
  }

  return { code: null, method: "none" };
}

export function shortNameFor(name: string): string {
  const cleaned = name
    .replace(/^摩根/, "")
    .replace(/（QDII）/gi, "")
    .replace(/\(QDII\)/gi, "")
    .replace(/人民币[A-Za-z]?$/g, "")
    .replace(/ETF联接[A-Za-z]?$/g, "")
    .replace(/指数$/g, "")
    .trim();
  return cleaned || name;
}

export function shareClassFor(name: string): string | undefined {
  const match = name.match(/(?:人民币|美元|港币)?\s*([A-Za-z])$/);
  const parens = name.match(/[（(]([A-Za-z])[)）]/);
  if (parens) return parens[1].toUpperCase();
  if (match && /[A-Za-z]/.test(match[1])) return match[1].toUpperCase();
  return undefined;
}

export function nextFundColor(existing: FundMaster[]): string {
  const used = new Set(existing.map((master) => master.color));
  return FUND_COLORS.find((color) => !used.has(color)) ?? FUND_COLORS[existing.length % FUND_COLORS.length];
}

export interface ProposedFundInput {
  code?: string;
  name?: string;
  currency?: Currency;
  platform?: Platform;
  colorIndex?: number;
}

export function proposeFundMaster(
  input: ProposedFundInput,
  existing: FundMaster[] = [],
  fallbackCode = `NEW-${Date.now().toString(36).toUpperCase()}`,
): FundMaster {
  const code = input.code?.trim() || fallbackCode;
  const name = input.name?.trim() || code;
  return {
    code,
    name,
    shortName: shortNameFor(name),
    aliases: [],
    shareClass: shareClassFor(name),
    currency: input.currency ?? "CNY",
    color:
      input.colorIndex === undefined
        ? nextFundColor(existing)
        : FUND_COLORS[input.colorIndex % FUND_COLORS.length],
    status: "active",
    platforms: input.platform ? [input.platform] : ["手动"],
    createdAt: todayISO(),
  };
}

export function masterFromPortfolio(books: { fund: FundMaster }[]): FundMaster[] {
  return books.map((book) => book.fund);
}
