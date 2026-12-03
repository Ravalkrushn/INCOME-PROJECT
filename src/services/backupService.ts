import { db } from '../database/db';
import type {
  BorrowLendRecord,
  BudgetRecord,
  RepaymentRecord,
  SavingsGoalRecord,
  SavingsMovementRecord,
  TransactionRecord,
  WalletRecord,
  WalletTransferRecord,
} from '../types';
import { announceFinanceChange } from './financeService';

interface FinanceBackup {
  app: 'Moneta';
  version: 2;
  exportedAt: string;
  data: {
    wallets: WalletRecord[];
    transactions: TransactionRecord[];
    transfers: WalletTransferRecord[];
    budgets: BudgetRecord[];
    goals: SavingsGoalRecord[];
    savingsMovements: SavingsMovementRecord[];
    borrowLend: BorrowLendRecord[];
    repayments: RepaymentRecord[];
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAmount(value: unknown, allowZero = false): value is number {
  return Number.isSafeInteger(value) && (allowZero ? Number(value) >= 0 : Number(value) > 0);
}

function hasUniqueIds(rows: Array<{ id: string }>): boolean {
  return rows.every((row) => typeof row.id === 'string' && row.id.length > 0) &&
    new Set(rows.map((row) => row.id)).size === rows.length;
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export async function createBackup(): Promise<FinanceBackup> {
  const [wallets, transactions, transfers, budgets, goals, savingsMovements, borrowLend, repayments] = await Promise.all([
    db.wallets.toArray(),
    db.transactions.toArray(),
    db.walletTransfers.toArray(),
    db.budgets.toArray(),
    db.savingsGoals.toArray(),
    db.savingsTransactions.toArray(),
    db.borrowLendRecords.toArray(),
    db.repayments.toArray(),
  ]);
  return {
    app: 'Moneta',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: { wallets, transactions, transfers, budgets, goals, savingsMovements, borrowLend, repayments },
  };
}

export async function restoreBackup(value: unknown): Promise<void> {
  if (!value || typeof value !== 'object') throw new Error('The selected file is not a valid Moneta backup.');
  const backup = value as { app?: unknown; version?: unknown; data?: Record<string, unknown> };
  const data = backup.data;
  const tableNames = ['wallets', 'transactions', 'transfers', 'budgets', 'goals', 'savingsMovements', 'borrowLend', 'repayments'] as const;
  if (backup.app !== 'Moneta' || ![1, 2].includes(Number(backup.version)) || !isObject(data) || tableNames.some((name) => !Array.isArray(data[name]))) {
    throw new Error('This backup is incomplete or uses an unsupported format.');
  }
  const wallets = data.wallets as unknown[];
  const transactions = data.transactions as unknown[];
  const transfers = data.transfers as unknown[];
  const budgets = data.budgets as unknown[];
  const goals = data.goals as unknown[];
  const savingsMovements = data.savingsMovements as unknown[];
  const borrowLend = data.borrowLend as unknown[];
  const repayments = data.repayments as unknown[];
  if (
    wallets.length !== 2 ||
    !wallets.every((wallet) =>
      isObject(wallet) &&
      ['cash', 'upi'].includes(String(wallet.id)) &&
      Number.isSafeInteger(wallet.balancePaise) &&
      typeof wallet.createdAt === 'string' &&
      typeof wallet.updatedAt === 'string',
    ) ||
    new Set(wallets.map((wallet) => (wallet as WalletRecord).id)).size !== 2
  ) {
    throw new Error('The backup contains invalid wallet data.');
  }
  if (!transactions.every((transaction) =>
    isObject(transaction) &&
    typeof transaction.id === 'string' &&
    ['income', 'expense'].includes(String(transaction.type)) &&
    ['cash', 'upi'].includes(String(transaction.walletId)) &&
    isAmount(transaction.amountPaise) &&
    typeof transaction.title === 'string' &&
    typeof transaction.category === 'string' &&
    isDate(transaction.date) &&
    typeof transaction.time === 'string' &&
    typeof transaction.description === 'string' &&
    typeof transaction.createdAt === 'string' &&
    typeof transaction.updatedAt === 'string',
  )) {
    throw new Error('The backup contains invalid transaction data.');
  }
  if (!transfers.every((transfer) =>
    isObject(transfer) &&
    typeof transfer.id === 'string' &&
    ['cash', 'upi'].includes(String(transfer.fromWallet)) &&
    ['cash', 'upi'].includes(String(transfer.toWallet)) &&
    transfer.fromWallet !== transfer.toWallet &&
    isAmount(transfer.amountPaise) &&
    isDate(transfer.date) &&
    typeof transfer.note === 'string' &&
    typeof transfer.createdAt === 'string' &&
    typeof transfer.updatedAt === 'string',
  )) throw new Error('The backup contains invalid wallet transfer data.');
  if (!budgets.every((budget) =>
    isObject(budget) &&
    typeof budget.id === 'string' &&
    typeof budget.month === 'string' &&
    budget.id === budget.month &&
    /^\d{4}-\d{2}$/.test(budget.month) &&
    isAmount(budget.limitPaise, true) &&
    isObject(budget.categoryLimits) &&
    Object.values(budget.categoryLimits).every((amount) => isAmount(amount, true)) &&
    typeof budget.createdAt === 'string' &&
    typeof budget.updatedAt === 'string',
  )) throw new Error('The backup contains invalid budget data.');
  if (!goals.every((goal) =>
    isObject(goal) &&
    typeof goal.id === 'string' &&
    typeof goal.name === 'string' &&
    goal.name.length > 0 &&
    isAmount(goal.targetPaise) &&
    typeof goal.targetDate === 'string' &&
    typeof goal.description === 'string' &&
    typeof goal.createdAt === 'string' &&
    typeof goal.updatedAt === 'string',
  )) throw new Error('The backup contains invalid savings goal data.');
  const goalIds = new Set(goals.map((goal) => (goal as SavingsGoalRecord).id));
  if (!savingsMovements.every((movement) =>
    isObject(movement) &&
    typeof movement.id === 'string' &&
    goalIds.has(String(movement.goalId)) &&
    ['allocate', 'withdraw'].includes(String(movement.type)) &&
    isAmount(movement.amountPaise) &&
    ['cash', 'upi'].includes(String(movement.walletId)) &&
    isDate(movement.date) &&
    typeof movement.createdAt === 'string' &&
    typeof movement.updatedAt === 'string',
  )) throw new Error('The backup contains invalid savings history.');
  if (!borrowLend.every((record) =>
    isObject(record) &&
    typeof record.id === 'string' &&
    ['lent', 'borrowed'].includes(String(record.direction)) &&
    typeof record.person === 'string' &&
    record.person.length > 0 &&
    isAmount(record.amountPaise) &&
    isAmount(record.pendingPaise, true) &&
    Number(record.pendingPaise) <= Number(record.amountPaise) &&
    ['cash', 'upi'].includes(String(record.walletId)) &&
    isDate(record.date) &&
    typeof record.purpose === 'string' &&
    typeof record.description === 'string' &&
    typeof record.createdAt === 'string' &&
    typeof record.updatedAt === 'string',
  )) throw new Error('The backup contains invalid borrow/lend data.');
  const records = new Map(borrowLend.map((record) => [(record as BorrowLendRecord).id, record as BorrowLendRecord]));
  if (!repayments.every((repayment) =>
    isObject(repayment) &&
    typeof repayment.id === 'string' &&
    records.has(String(repayment.recordId)) &&
    isAmount(repayment.amountPaise) &&
    (repayment.walletId === undefined || ['cash', 'upi'].includes(String(repayment.walletId))) &&
    (backup.version === 1 || ['cash', 'upi'].includes(String(repayment.walletId))) &&
    isDate(repayment.date) &&
    typeof repayment.createdAt === 'string' &&
    typeof repayment.updatedAt === 'string',
  )) throw new Error('The backup contains invalid repayment data.');
  if (
    !hasUniqueIds(wallets as WalletRecord[]) ||
    !hasUniqueIds(transactions as TransactionRecord[]) ||
    !hasUniqueIds(transfers as WalletTransferRecord[]) ||
    !hasUniqueIds(budgets as BudgetRecord[]) ||
    !hasUniqueIds(goals as SavingsGoalRecord[]) ||
    !hasUniqueIds(savingsMovements as SavingsMovementRecord[]) ||
    !hasUniqueIds(borrowLend as BorrowLendRecord[]) ||
    !hasUniqueIds(repayments as RepaymentRecord[])
  ) throw new Error('The backup contains duplicate or missing record IDs.');

  const repaymentTotals = new Map<string, number>();
  for (const repayment of repayments as RepaymentRecord[]) {
    repaymentTotals.set(repayment.recordId, (repaymentTotals.get(repayment.recordId) ?? 0) + repayment.amountPaise);
  }
  if ((borrowLend as BorrowLendRecord[]).some((record) =>
    repaymentTotals.get(record.id) !== record.amountPaise - record.pendingPaise,
  )) throw new Error('The backup’s repayment history does not match pending balances.');

  const restoredWallets = wallets as WalletRecord[];
  const restoredRecords = borrowLend as BorrowLendRecord[];
  const restoredRepayments = (repayments as RepaymentRecord[]).map((repayment) => ({
    ...repayment,
    walletId: repayment.walletId ?? records.get(repayment.recordId)!.walletId,
  }));
  if (backup.version === 1) {
    for (const record of restoredRecords) {
      if (record.direction === 'borrowed') {
        const wallet = restoredWallets.find((item) => item.id === record.walletId)!;
        wallet.balancePaise -= record.amountPaise;
      }
    }
  }

  await db.transaction(
    'rw',
    [db.wallets, db.transactions, db.walletTransfers, db.budgets, db.savingsGoals, db.savingsTransactions, db.borrowLendRecords, db.repayments],
    async () => {
      await Promise.all([
        db.wallets.clear(), db.transactions.clear(), db.walletTransfers.clear(), db.budgets.clear(),
        db.savingsGoals.clear(), db.savingsTransactions.clear(), db.borrowLendRecords.clear(), db.repayments.clear(),
      ]);
      await Promise.all([
        db.wallets.bulkPut(restoredWallets),
        db.transactions.bulkPut(transactions as TransactionRecord[]),
        db.walletTransfers.bulkPut(transfers as WalletTransferRecord[]),
        db.budgets.bulkPut(budgets as BudgetRecord[]),
        db.savingsGoals.bulkPut(goals as SavingsGoalRecord[]),
        db.savingsTransactions.bulkPut(savingsMovements as SavingsMovementRecord[]),
        db.borrowLendRecords.bulkPut(borrowLend as BorrowLendRecord[]),
        db.repayments.bulkPut(restoredRepayments),
      ]);
    },
  );
  announceFinanceChange();
}

export function downloadJson(value: unknown, filename: string): void {
  downloadBlob(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), filename);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
