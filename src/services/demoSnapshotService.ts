import { createDefaultLayout } from "@/src/components/portfolio/layout";
import { demoPortfolio, realPortfolio } from "@/src/data";
import { migratePortfolioDates } from "@/src/domain/dateTruth";
import type { DemoSnapshot, DemoSnapshotId } from "@/src/domain/types";

export class ReadOnlyDemoError extends Error {
  readonly code = "READ_ONLY_DEMO";

  constructor() {
    super("比赛演示是只读快照；请回到明账后录入");
    this.name = "ReadOnlyDemoError";
  }
}

export function assertDemoWritable(): never {
  throw new ReadOnlyDemoError();
}

const SNAPSHOTS: DemoSnapshot[] = [
  {
    id: "demo-real",
    label: "真实演示快照（已脱敏）",
    bigLedger: migratePortfolioDates({ ...structuredClone(realPortfolio), source: "real" }),
    layout: { ...createDefaultLayout("real"), locked: true },
  },
  {
    id: "demo-sim",
    label: "模拟演示快照（合成）",
    bigLedger: migratePortfolioDates({ ...structuredClone(demoPortfolio), source: "demo" }),
    layout: { ...createDefaultLayout("demo"), locked: true },
  },
];

export function listDemoSnapshots(): DemoSnapshot[] {
  return SNAPSHOTS.map((snapshot) => structuredClone(snapshot));
}

export function getDemoSnapshot(id: DemoSnapshotId): DemoSnapshot | null {
  const snapshot = SNAPSHOTS.find((item) => item.id === id);
  return snapshot ? structuredClone(snapshot) : null;
}
