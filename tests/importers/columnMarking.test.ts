import { describe, expect, it } from "vitest";
import {
  columnMappingError,
  createColumnTemplate,
  detectColumnMapping,
  inspectTableFile,
  parseTableWithMapping,
  templateMatches,
} from "@/src/importers/columnMarking";
import { buildImportDraft, updateDraftFundMaster } from "@/src/importers/importService";
import { flowDateInfo } from "@/src/domain/dateTruth";
import { createUserLedger } from "@/src/domain/portfolio";
import { createMemoryRepository } from "@/src/storage/memory";
import type { FundMaster } from "@/src/domain/types";

function master(code = "900001"): FundMaster {
  return {
    code,
    name: "列标记测试基金",
    shortName: "列标记",
    aliases: [],
    currency: "CNY",
    color: "#3F5B8A",
    status: "active",
    platforms: ["手动"],
    createdAt: "2026-01-01",
  };
}

const CSV = [
  "日期,基金代码,基金名称,类型,金额,份额,净值,备注",
  "2026-08-20,900001,列标记测试基金,定投,300,240,1.25,单日期",
].join("\n");

const BOTH = [
  "申购日,确认日期,基金代码,基金名称,类型,金额",
  "2026-08-20,2026-08-21,900001,列标记测试基金,定投,300",
].join("\n");

const CONFIRM_ONLY = [
  "确认日期,基金代码,基金名称,类型,金额",
  "2026-08-20,900001,列标记测试基金,定投,300",
].join("\n");

const BOTH_CONFIRM_FIRST = [
  "确认日期,申购日,基金代码,基金名称,类型,金额",
  "2026-08-21,2026-08-20,900001,列标记测试基金,定投,300",
].join("\n");

describe("column marking", () => {
  it("inspects CSV and detects a single date column", async () => {
    const inspection = (await inspectTableFile(new File([CSV], "single.csv", { type: "text/csv" })))!;
    expect(inspection.headers).toEqual(["日期", "基金代码", "基金名称", "类型", "金额", "份额", "净值", "备注"]);
    const mapping = detectColumnMapping(inspection.headers);
    expect(mapping).toMatchObject({
      dateColumn: "日期",
      dateRole: "trade",
      amountColumn: "金额",
      sharesColumn: "份额",
      navColumn: "净值",
      codeColumn: "基金代码",
    });
    expect(columnMappingError(mapping)).toBeNull();
  });

  it("does not treat a confirm-only header as the purchase date", async () => {
    const inspection = (await inspectTableFile(new File([CONFIRM_ONLY], "confirm.csv", { type: "text/csv" })))!;
    expect(detectColumnMapping(inspection.headers)).toMatchObject({
      dateColumn: "确认日期",
      dateRole: "confirm",
    });
  });

  it("detects both dates even when the confirm column comes first", async () => {
    const inspection = (await inspectTableFile(new File([BOTH_CONFIRM_FIRST], "both-first.csv", { type: "text/csv" })))!;
    expect(detectColumnMapping(inspection.headers)).toMatchObject({
      dateColumn: "申购日",
      confirmColumn: "确认日期",
      dateRole: "both",
    });
  });

  it("creates an L1 user-marked date when a single date is marked as purchase", async () => {
    const inspection = (await inspectTableFile(new File([CSV], "single.csv", { type: "text/csv" })))!;
    const mapping = detectColumnMapping(inspection.headers);
    const parsed = parseTableWithMapping(inspection, mapping);
    const tx = parsed.transactions[0];
    expect(tx).toMatchObject({ tradeDate: "2026-08-20", confirmDate: undefined, sourceLevel: "manual" });
    expect(tx.dateTruth).toMatchObject({
      level: "L1",
      anchorKind: "trade",
      origin: "user-marked",
      tradeDate: "2026-08-20",
    });
    const fund = master();
    expect(flowDateInfo(tx as never, "trade", fund)).toMatchObject({ date: "2026-08-20", inferred: false });
    expect(flowDateInfo(tx as never, "confirm", fund).inferred).toBe(true);
  });

  it("marks a single date as confirm and infers the trade date for the other basis", async () => {
    const inspection = (await inspectTableFile(new File([CONFIRM_ONLY], "confirm.csv", { type: "text/csv" })))!;
    const mapping = detectColumnMapping(inspection.headers);
    const tx = parseTableWithMapping(inspection, mapping).transactions[0];
    expect(tx).toMatchObject({ tradeDate: undefined, confirmDate: "2026-08-20" });
    expect(tx.dateTruth).toMatchObject({ level: "L1", anchorKind: "confirm", origin: "user-marked" });
    const fund = master();
    expect(flowDateInfo(tx as never, "confirm", fund)).toMatchObject({ date: "2026-08-20", inferred: false });
    expect(flowDateInfo(tx as never, "trade", fund).inferred).toBe(true);
  });

  it("keeps both dates when the file has purchase and confirm columns", async () => {
    const inspection = (await inspectTableFile(new File([BOTH], "both.csv", { type: "text/csv" })))!;
    const mapping = detectColumnMapping(inspection.headers);
    expect(mapping).toMatchObject({ dateColumn: "申购日", confirmColumn: "确认日期", dateRole: "both" });
    const parsed = parseTableWithMapping(inspection, mapping);
    expect(parsed.transactions[0].dateTruth).toMatchObject({
      level: "L1",
      tradeDate: "2026-08-20",
      confirmDate: "2026-08-21",
      inferredFields: [],
    });
  });

  it("preserves the marked truth through the import draft", async () => {
    const inspection = (await inspectTableFile(new File([CSV], "single.csv", { type: "text/csv" })))!;
    const mapping = detectColumnMapping(inspection.headers);
    const parsed = parseTableWithMapping(inspection, mapping);
    const draft = buildImportDraft([parsed], createUserLedger("2026-12-01"), "user");
    const row = draft.groups.flatMap((group) => group.rows)[0];
    expect(row.transaction.dateTruth).toMatchObject({
      level: "L1",
      origin: "user-marked",
      tradeDate: "2026-08-20",
    });
  });

  it("keeps the marked L1 when a new fund is renamed in review", async () => {
    const inspection = (await inspectTableFile(new File([CSV], "single.csv", { type: "text/csv" })))!;
    const mapping = detectColumnMapping(inspection.headers);
    const parsed = parseTableWithMapping(inspection, mapping);
    const draft = buildImportDraft([parsed], createUserLedger("2026-12-01"), "user");
    const renamed = updateDraftFundMaster(draft, "900001", { name: "列标记测试基金（改名）" });
    const row = renamed.groups.flatMap((group) => group.rows)[0];
    expect(row.transaction.dateTruth).toMatchObject({ level: "L1", origin: "user-marked" });
  });

  it("matches templates only when the header structure is identical", () => {
    const headers = ["日期", "基金代码", "金额"];
    const template = createColumnTemplate("a.csv", headers, {
      dateColumn: "日期",
      dateRole: "trade",
      amountColumn: "金额",
      codeColumn: "基金代码",
    });
    expect(templateMatches(template, headers)).toBe(true);
    expect(templateMatches(template, ["日期", "基金代码", "金额", "备注"])).toBe(false);
  });

  it("round-trips templates through the repository", async () => {
    const repo = createMemoryRepository();
    const template = createColumnTemplate("a.csv", ["日期", "金额"], {
      dateColumn: "日期",
      dateRole: "trade",
      amountColumn: "金额",
    });
    await repo.saveColumnTemplate(template);
    expect(await repo.loadColumnTemplates()).toEqual([template]);
  });

  it("rejects a mapping without an amount column", () => {
    expect(columnMappingError({ dateColumn: "日期", dateRole: "trade", amountColumn: "" })).toContain("金额");
  });
});
