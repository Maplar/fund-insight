import type { FundMaster, Portfolio, PortfolioSource } from "@/src/domain/types";
import type { BuildDraftOptions, ImportDraft, ParsedFile, ParsedTransaction } from "@/src/importers/types";
import { buildImportDraft } from "@/src/importers/importService";
import { recognizeScreenshot, type OcrProgress } from "@/src/ocr/engine";
import type { OcrPageType, OcrResult } from "@/src/ocr/parse";

export interface OcrFileOutcome {
  fileName: string;
  result: OcrResult;
  parsed: ParsedFile;
}

export function ocrResultToParsedFile(result: OcrResult, fileName: string): ParsedFile {
  const sourceLevel = result.pageType === "cmb_list" ? "list" : "detail";
  const transactions: ParsedTransaction[] = result.rows.map((row, index) => ({
    sourceRow: index + 2,
    fundCode: row.fundCode,
    fundName: row.fundName,
    platform: row.platform,
    channel: row.channel,
    type: row.type,
    status: row.status,
    currency: "CNY",
    amount: row.amount,
    fee: row.fee,
    shares: row.shares,
    nav: row.nav,
    tradeDate: row.tradeDate,
    confirmDate: row.confirmDate,
    sourceLevel,
    dateBasis: row.dateBasisHint,
    confidence: row.confidence,
    note: row.note,
    rawText: undefined,
  }));
  const warnings = [...result.warnings];
  for (const row of result.rows) {
    for (const warning of row.warnings) {
      if (!warnings.includes(warning)) warnings.push(warning);
    }
  }
  return {
    fileName,
    kind: "ocr",
    transactions,
    valuations: [],
    plans: [],
    warnings,
    platform: result.rows[0]?.platform,
  };
}

export async function recognizeOcrFiles(
  files: File[],
  masters: FundMaster[],
  pageType: OcrPageType,
  onProgress?: (fileName: string, status: string, progress: number) => void,
): Promise<OcrFileOutcome[]> {
  const outcomes: OcrFileOutcome[] = [];
  for (const file of files) {
    const result = await recognizeScreenshot(file, masters, pageType, (status, progress) => {
      onProgress?.(file.name, status, progress);
    });
    outcomes.push({
      fileName: file.name,
      result,
      parsed: ocrResultToParsedFile(result, file.name),
    });
  }
  return outcomes;
}

export function buildOcrDraft(
  outcomes: OcrFileOutcome[],
  portfolio: Portfolio,
  source: PortfolioSource,
  options: BuildDraftOptions = {},
): ImportDraft {
  return buildImportDraft(
    outcomes.map((outcome) => outcome.parsed),
    portfolio,
    source,
    options,
  );
}

export type { OcrProgress };
