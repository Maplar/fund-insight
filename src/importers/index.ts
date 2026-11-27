import { parseCsvText } from "./csvAdapter";
import type { ParsedFile } from "./types";

export * from "./types";
export { CSV_TEMPLATE } from "./genericRows";
export {
  allDraftRows,
  assignRowsToFund,
  buildImportDraft,
  createDraftFund,
  decideDraftDuplicate,
  draftToCommitPlan,
  isTrustedImportSource,
  removeDraftFund,
  setDraftFundConfirmed,
  toggleDraftRow,
  toggleDraftValuation,
  updateDraftFundMaster,
  validateDraft,
} from "./importService";

export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

export async function parseImportFiles(files: File[]): Promise<ParsedFile[]> {
  const results: ParsedFile[] = [];
  for (const file of files) {
    if (file.size > MAX_IMPORT_BYTES) {
      throw new Error(`「${file.name}」超过 8 MB，请先拆分或导出更小的账本。`);
    }
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
      results.push(parseCsvText(await file.text(), file.name));
      continue;
    }
    if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
      const { parseExcelBuffer } = await import("./excelAdapter");
      results.push(parseExcelBuffer(await file.arrayBuffer(), file.name));
      continue;
    }
    if (lower.endsWith(".pdf")) {
      const { parsePdfFile } = await import("./pdfAdapter");
      results.push(await parsePdfFile(file));
      continue;
    }
    throw new Error(`「${file.name}」暂不支持；请使用 .xlsx、.xls、.csv 或文本层 PDF。`);
  }
  return results;
}
