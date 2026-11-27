import { isWritableSource, type WritableSource } from "@/src/domain/sources";
import type { PortfolioSource } from "@/src/domain/types";

export class ReadOnlySourceError extends Error {
  readonly code = "READ_ONLY_SOURCE";

  constructor(readonly source: PortfolioSource) {
    super("当前为只读演示，请回到明账后录入");
    this.name = "ReadOnlySourceError";
  }
}

export function assertWritable(source: PortfolioSource): asserts source is WritableSource {
  if (!isWritableSource(source)) throw new ReadOnlySourceError(source);
}
