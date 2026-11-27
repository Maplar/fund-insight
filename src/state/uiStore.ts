import { create } from "zustand";
import type { ImportDraft } from "@/src/importers/types";

interface UiState {
  importOpen: boolean;
  ocrOpen: boolean;
  addFundOpen: boolean;
  catalogOpen: boolean;
  review: ImportDraft | null;
  editingTransaction: { fundCode: string; transactionId: string } | null;
  layoutEditing: boolean;
  mobileRailOpen: boolean;
  manualEntryOpen: boolean;
  manualEntryFundCode: string | null;
  manualEntryMode: "transaction" | "valuation";
  openManualEntry: (options?: { fundCode?: string | null; mode?: "transaction" | "valuation" }) => void;
  closeManualEntry: () => void;
  setImportOpen: (open: boolean) => void;
  setOcrOpen: (open: boolean) => void;
  setAddFundOpen: (open: boolean) => void;
  setCatalogOpen: (open: boolean) => void;
  setReview: (draft: ImportDraft | null) => void;
  setEditingTransaction: (value: { fundCode: string; transactionId: string } | null) => void;
  setLayoutEditing: (value: boolean) => void;
  setMobileRailOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  importOpen: false,
  ocrOpen: false,
  addFundOpen: false,
  catalogOpen: false,
  review: null,
  editingTransaction: null,
  layoutEditing: false,
  mobileRailOpen: false,
  manualEntryOpen: false,
  manualEntryFundCode: null,
  manualEntryMode: "transaction",
  openManualEntry: (options) =>
    set({
      manualEntryOpen: true,
      manualEntryFundCode: options?.fundCode ?? null,
      manualEntryMode: options?.mode ?? "transaction",
    }),
  closeManualEntry: () => set({ manualEntryOpen: false, manualEntryFundCode: null }),
  setImportOpen: (importOpen) => set({ importOpen }),
  setOcrOpen: (ocrOpen) => set({ ocrOpen }),
  setAddFundOpen: (addFundOpen) => set({ addFundOpen }),
  setCatalogOpen: (catalogOpen) => set({ catalogOpen }),
  setReview: (review) => set({ review }),
  setEditingTransaction: (editingTransaction) => set({ editingTransaction }),
  setLayoutEditing: (layoutEditing) => set({ layoutEditing }),
  setMobileRailOpen: (mobileRailOpen) => set({ mobileRailOpen }),
}));
