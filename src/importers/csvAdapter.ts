import Papa from "papaparse";
import type { ParsedFile } from "./types";
import { parseGenericRows } from "./genericRows";

export function parseCsvText(textContent: string, fileName: string): ParsedFile {
  const result = Papa.parse<Record<string, unknown>>(textContent, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });
  const fatal = result.errors.find(
    (error) => error.type === "Delimiter" || error.code === "UndetectableDelimiter",
  );
  if (fatal) throw new Error("CSV 分隔符无法识别，请使用 UTF-8 逗号分隔文件。");

  const headers = (result.meta.fields ?? []).map((field) => field.trim());
  const rows: unknown[][] = [
    headers,
    ...result.data.map((record) => headers.map((header) => record[header])),
  ];
  const generic = parseGenericRows(rows, fileName);
  return {
    fileName,
    kind: "csv",
    transactions: generic.transactions,
    valuations: generic.valuations,
    plans: [],
    warnings: generic.warnings,
  };
}
