import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Columns3, Table2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ColumnDateRole, ColumnMapping, ColumnTemplate } from "@/src/domain/types";
import type { TableInspection } from "@/src/importers/columnMarking";
import { columnMappingError, detectColumnMapping, templateMatches } from "@/src/importers/columnMarking";

const NONE = "__none__";

function Field({
  label,
  value,
  headers,
  onChange,
  optional,
}: {
  label: string;
  value: string | undefined;
  headers: string[];
  onChange: (value: string | undefined) => void;
  optional?: boolean;
}) {
  return (
    <label className="grid gap-1 text-[10px] text-muted-foreground">
      {label}{optional ? "（可选）" : ""}
      <select
        value={value ?? NONE}
        onChange={(event) => onChange(event.target.value === NONE ? undefined : event.target.value)}
        className="h-8 w-full min-w-0 border border-input bg-transparent px-2 text-[11px] text-ink"
      >
        <option value={NONE}>不指定</option>
        {headers.map((header) => <option key={header} value={header}>{header}</option>)}
      </select>
    </label>
  );
}

function Preview({ inspection }: { inspection: TableInspection }) {
  const rows = inspection.rows.slice(inspection.headerRow + 1, inspection.headerRow + 4);
  return (
    <div className="max-h-[150px] w-full min-w-0 max-w-full overflow-x-auto border border-rule">
      <table className="w-max min-w-[520px] border-collapse text-left text-[9.5px]">
        <thead className="sticky top-0 bg-[color:var(--paper)]">
          <tr>{inspection.headers.map((header) => <th key={header} className="border-b border-rule px-1.5 py-1 font-medium">{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {inspection.headers.map((header, cellIndex) => (
                <td key={header} className="max-w-[130px] truncate border-b border-rule/50 px-1.5 py-1 text-muted-foreground">
                  {String(row[cellIndex] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ColumnMarkingDialog({
  inspection,
  templates,
  onCancel,
  onConfirm,
}: {
  inspection: TableInspection | null;
  templates: ColumnTemplate[];
  onCancel: () => void;
  onConfirm: (mapping: ColumnMapping, saveTemplate: boolean) => void;
}) {
  const matchedTemplate = useMemo(
    () => (inspection ? templates.find((template) => templateMatches(template, inspection.headers)) : undefined),
    [inspection, templates],
  );
  const detected = useMemo(
    () => (inspection ? detectColumnMapping(inspection.headers) : null),
    [inspection],
  );
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [saveTemplate, setSaveTemplate] = useState(false);

  useEffect(() => {
    if (!inspection) {
      setMapping(null);
      return;
    }
    setMapping(matchedTemplate ? { ...matchedTemplate.mapping } : detectColumnMapping(inspection.headers));
    setSaveTemplate(false);
  }, [inspection, matchedTemplate]);

  if (!inspection || !mapping) return null;
  const error = columnMappingError(mapping);
  const update = (patch: Partial<ColumnMapping>) => setMapping((current) => current ? { ...current, ...patch } : current);
  const setDateRole = (role: ColumnDateRole) => {
    const headers = inspection.headers;
    const tradeGuess = detected?.dateColumn && !detected.confirmColumn
      ? detected.dateColumn
      : headers.find((header) => header === "日期" || (header.includes("日期") && !/确认|到账|净值/.test(header))) ?? detected?.dateColumn ?? mapping.dateColumn;
    const confirmGuess = detected?.confirmColumn ??
      headers.find((header) => header.includes("确认")) ??
      mapping.confirmColumn ??
      tradeGuess;
    update({
      dateRole: role,
      dateColumn: role === "confirm" ? confirmGuess : tradeGuess,
      confirmColumn: role === "both" ? confirmGuess : undefined,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] min-w-0 max-w-[calc(100vw-1rem)] overflow-x-hidden overflow-y-auto rounded-[16px] border-[color:var(--site-border)] bg-[color:var(--site-surface)] sm:max-w-[800px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Columns3 className="size-4" />
            确认列语义
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {inspection.fileName} · 先确认日期列是申购日还是确认日；未确认前不会进入审核或写入账本。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <span className="border border-rule px-2 py-1">{inspection.headers.length} 列</span>
          <span className="border border-rule px-2 py-1">{inspection.kind === "csv" ? "CSV" : "Excel"}</span>
          {matchedTemplate ? (
            <span className="border border-[color:var(--pine)] px-2 py-1 text-[color:var(--pine)]">
              已匹配模板：{matchedTemplate.name}
            </span>
          ) : templates.length > 0 ? (
            <span className="border border-[color:var(--amber)] px-2 py-1 text-[color:var(--amber)]">
              列结构变化，请重新标记
            </span>
          ) : (
            <span className="border border-rule px-2 py-1 text-muted-foreground">未匹配已保存模板</span>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            日期列
            <select
              value={mapping.dateColumn}
              onChange={(event) => update({ dateColumn: event.target.value })}
              className="h-8 w-full min-w-0 border border-input bg-transparent px-2 text-[11px] text-ink"
            >
              {inspection.headers.map((header) => <option key={header} value={header}>{header}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            日期语义
            <select
              value={mapping.dateRole}
              onChange={(event) => setDateRole(event.target.value as ColumnDateRole)}
              className="h-8 w-full min-w-0 border border-input bg-transparent px-2 text-[11px] text-ink"
            >
              <option value="trade">申购日</option>
              <option value="confirm">确认日</option>
              <option value="both">双日期（申购日 + 确认日）</option>
            </select>
          </label>
          {mapping.dateRole === "both" ? (
            <Field
              label="确认日期列"
              value={mapping.confirmColumn}
              headers={inspection.headers}
              onChange={(value) => update({ confirmColumn: value })}
            />
          ) : null}
          <Field label="金额列" value={mapping.amountColumn} headers={inspection.headers} onChange={(value) => update({ amountColumn: value ?? "" })} />
          <Field label="基金代码列" value={mapping.codeColumn} headers={inspection.headers} onChange={(value) => update({ codeColumn: value })} optional />
          <Field label="基金名称列" value={mapping.nameColumn} headers={inspection.headers} onChange={(value) => update({ nameColumn: value })} optional />
          <Field label="类型列" value={mapping.typeColumn} headers={inspection.headers} onChange={(value) => update({ typeColumn: value })} optional />
          <Field label="份额列" value={mapping.sharesColumn} headers={inspection.headers} onChange={(value) => update({ sharesColumn: value })} optional />
          <Field label="净值列" value={mapping.navColumn} headers={inspection.headers} onChange={(value) => update({ navColumn: value })} optional />
          <Field label="状态列" value={mapping.statusColumn} headers={inspection.headers} onChange={(value) => update({ statusColumn: value })} optional />
        </div>

        <div className="hidden border border-rule bg-[color:var(--paper)]/50 px-2.5 py-2 text-[10px] leading-relaxed text-muted-foreground sm:block">
          <div className="mb-1 flex items-center gap-1.5 font-medium text-ink"><Table2 className="size-3.5" /> 前 3 行预览</div>
          <Preview inspection={inspection} />
        </div>

        {error ? (
          <div className="margin-note flex items-center gap-1.5 text-[11px]" data-severity="error">
            <AlertTriangle className="size-3.5" />
            {error}
          </div>
        ) : (
          <div className="text-[10px] text-muted-foreground">
            {mapping.dateRole === "both"
              ? "两列日期都会保留为 L1 用户标注。"
              : "单日期按你的标记作为 L1 用户标注，另一口径仅计算时推断，不冒充真实日期。"}
            {!mapping.typeColumn ? " 未标记类型列时，表内记录按买入处理。" : ""}
          </div>
        )}

        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <input type="checkbox" checked={saveTemplate} onChange={(event) => setSaveTemplate(event.target.checked)} />
          保存为列模板，下次同列头文件复用
        </label>

        <DialogFooter>
          <Button variant="outline" className="" onClick={onCancel}>取消</Button>
          <Button
            className=""
            disabled={Boolean(error)}
            onClick={() => onConfirm(mapping, saveTemplate)}
          >
            确认列语义并解析
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
