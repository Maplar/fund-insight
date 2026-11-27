import type {
  DashboardLayout,
  FundMaster,
  Plan,
  Portfolio,
  Transaction,
  Valuation,
} from "@/src/domain/types";
import type { PortfolioRepository } from "@/src/storage/types";
import { migrateToUserLedger } from "@/src/storage/migration";
import { createPortfolioService, type PortfolioService } from "./portfolioService";
import type { ImportCommitPlan, MutationOptions } from "./types";

export class UserLedgerService {
  private readonly service: PortfolioService;

  constructor(private readonly repository: PortfolioRepository) {
    this.service = createPortfolioService(repository);
  }

  ensure(): Promise<Portfolio> {
    return migrateToUserLedger(this.repository);
  }

  async load(): Promise<Portfolio> {
    return (await this.service.load("user")) ?? this.ensure();
  }

  addFund(master: FundMaster, options: MutationOptions = {}) {
    return this.service.addFund("user", master, options);
  }

  updateFund(code: string, patch: Partial<FundMaster>, options: MutationOptions = {}) {
    return this.service.updateFund("user", code, patch, options);
  }

  setFundStatus(code: string, status: FundMaster["status"], options: MutationOptions = {}) {
    return this.service.setFundStatus("user", code, status, options);
  }

  addTransaction(fundCode: string, transaction: Transaction, options: MutationOptions = {}) {
    return this.service.addTransaction("user", fundCode, transaction, options);
  }

  updateTransaction(
    fundCode: string,
    transactionId: string,
    patch: Partial<Transaction>,
    options: MutationOptions = {},
  ) {
    return this.service.updateTransaction("user", fundCode, transactionId, patch, options);
  }

  addValuation(
    fundCode: string,
    valuation: Omit<Valuation, "fundCode"> & { fundCode?: string },
    options: MutationOptions = {},
  ) {
    return this.service.addValuation("user", fundCode, valuation, options);
  }

  updatePlan(code: string, plan: Plan | null, options: MutationOptions = {}) {
    return this.service.updatePlan("user", code, plan, options);
  }

  commitImport(plan: ImportCommitPlan) {
    return this.service.commitImport("user", plan);
  }

  rollbackBatch(batchId: string) {
    return this.service.rollbackBatch("user", batchId);
  }

  reset() {
    return this.service.resetSource("user");
  }

  listBatches() {
    return this.service.listBatches("user");
  }

  loadLayout() {
    return this.service.loadLayout("user");
  }

  saveLayout(layout: DashboardLayout) {
    return this.service.saveLayout({ ...layout, source: "user" });
  }

  undo() {
    return this.service.undo();
  }

  redo() {
    return this.service.redo();
  }

  exportBackup() {
    return this.service.exportBackup();
  }
}

export function createUserLedgerService(repository: PortfolioRepository): UserLedgerService {
  return new UserLedgerService(repository);
}
