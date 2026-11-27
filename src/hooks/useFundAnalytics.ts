import { useMemo } from "react";
import { buildFundAnalytics, type FundAnalytics } from "@/src/services/analytics";
import { useAppData } from "@/src/app/AppDataProvider";
import type { FundBook } from "@/src/domain/types";

export function useFundAnalytics(book: FundBook | null): FundAnalytics | null {
  const { dateBasis } = useAppData();
  return useMemo(() => (book ? buildFundAnalytics(book, dateBasis) : null), [book, dateBasis]);
}
