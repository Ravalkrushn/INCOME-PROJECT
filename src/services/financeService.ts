import { db } from '../database/db';
import type {
  BorrowLendRecord,
  BudgetRecord,
  FinanceSnapshot,
  RepaymentRecord,
  SavingsGoalRecord,
  SavingsMovementRecord,
  TransactionRecord,
  TransactionType,
  WalletId,
  WalletRecord,
  WalletTransferRecord,
} from '../types';

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();

export const defaultCategories = () => {
  const timestamp = now();
  return [
    ...['Father', 'Personal', 'Other'].map((name) => ({
      id: `income-${name}`,
      type: 'income' as const,
      name,
      createdAt: timestamp,
      updatedAt: timestamp,
    })),
    ...[
      'Food & Snacks', 'Transportation', 'BRTS', 'Auto / Rickshaw', 'College', 'Shopping',
      'Mobile Recharge', 'Personal Care', 'Entertainment', 'Friends & Outings', 'Other',
    ].map((name) => ({
      id: `expense-${name}`,
      type: 'expense' as const,
      name,
      createdAt: timestamp,
      updatedAt: timestamp,
    })),
  ];
};

export async function initializeLocalFinance(): Promise<void> {
  const time = now();
  await db.wallets.bulkPut([
    { id: 'cash', balancePaise: 0, createdAt: time, updatedAt: time },
    { id: 'upi', balancePaise: 0, createdAt: time, updatedAt: time },
  ]);
  const month = getMonthKey();
  await db.budgets.put({ id: month, month, limitPaise: 300_000, categoryLimits: {}, createdAt: time, updatedAt: time });
}

function assertAmount(amountPaise: number): void {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('Enter an amount greater than zero.');
  }
}

async function changeWalletBalance(walletId: WalletId, deltaPaise: number, allowNegative = false): Promise<void> {
  const wallet = await db.wallets.get(walletId);
  if (!wallet) throw new Error('Wallet was not found. Reload the app and try again.');
  const next = wallet.balancePaise + deltaPaise;
  if (!Number.isSafeInteger(next) || (!allowNegative && next < 0)) {
    throw new Error('This action would make the selected wallet balance negative.');
  }
  await db.wallets.update(walletId, { balancePaise: next, updatedAt: now() });
}

export function parseAmountToPaise(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return NaN;
  const [rupees, paise = ''] = value.trim().split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
}

export function formatRupees(paise: number, options?: { compact?: boolean }): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    notation: options?.compact ? 'compact' : 'standard',
  }).format(rupees);
}

export async function getFinanceSnapshot(): Promise<FinanceSnapshot> {
  const [wallets, transactions, transfers, budgets, goals, savingsMovements, borrowLend, repayments, settings] =
    await Promise.all([
      db.wallets.toArray(),
      db.transactions.orderBy('date').reverse().toArray(),
      db.walletTransfers.orderBy('date').reverse().toArray(),
      db.budgets.toArray(),
      db.savingsGoals.toArray(),
      db.savingsTransactions.orderBy('date').reverse().toArray(),
      db.borrowLendRecords.orderBy('date').reverse().toArray(),
      db.repayments.orderBy('date').reverse().toArray(),
      db.userSettings.get('preferences'),
    ]);
  return { wallets, transactions, transfers, budgets, goals, savingsMovements, borrowLend, repayments, settings };
}

export async function saveTransaction(input: Omit<TransactionRecord, 'id' | 'createdAt' | 'updatedAt'>, editId?: string) {
  assertAmount(input.amountPaise);
  if (!input.title.trim() || !input.category.trim()) throw new Error('Add a title and category.');
  await db.transaction('rw', [db.transactions, db.wallets], async () => {
    const previous = editId ? await db.transactions.get(editId) : undefined;
    if (editId && !previous) throw new Error('This transaction no longer exists.');
    if (previous) {
      await changeWalletBalance(previous.walletId, previous.type === 'income' ? -previous.amountPaise : previous.amountPaise, true);
    }
    await changeWalletBalance(input.walletId, input.type === 'income' ? input.amountPaise : -input.amountPaise, Boolean(previous));
    const time = now();
    const transaction: TransactionRecord = {
      ...input,
      title: input.title.trim(),
      description: input.description.trim(),
      id: previous?.id ?? id(),
      createdAt: previous?.createdAt ?? time,
      updatedAt: time,
    };
    await db.transactions.put(transaction);
  });
  announceFinanceChange();
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  await db.transaction('rw', [db.transactions, db.wallets], async () => {
    const transaction = await db.transactions.get(transactionId);
    if (!transaction) throw new Error('This transaction no longer exists.');
    await changeWalletBalance(
      transaction.walletId,
      transaction.type === 'income' ? -transaction.amountPaise : transaction.amountPaise,
      true,
    );
    await db.transactions.delete(transactionId);
  });
  announceFinanceChange();
}

export async function transferBetweenWallets(input: {
  fromWallet: WalletId;
  toWallet: WalletId;
  amountPaise: number;
  date: string;
  note: string;
}): Promise<void> {
  assertAmount(input.amountPaise);
  if (input.fromWallet === input.toWallet) throw new Error('Choose two different wallets.');
  await db.transaction('rw', [db.wallets, db.walletTransfers], async () => {
    await changeWalletBalance(input.fromWallet, -input.amountPaise);
    await changeWalletBalance(input.toWallet, input.amountPaise);
    const time = now();
    const transfer: WalletTransferRecord = { ...input, id: id(), createdAt: time, updatedAt: time };
    await db.walletTransfers.add(transfer);
  });
  announceFinanceChange();
}

export async function saveBudget(month: string, limitPaise: number, categoryLimits: Record<string, number>) {
  if (!Number.isSafeInteger(limitPaise) || limitPaise < 0) throw new Error('Enter a valid budget amount.');
  if (Object.values(categoryLimits).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
    throw new Error('Enter valid category budget amounts.');
  }
  const time = now();
  const previous = await db.budgets.get(month);
  const budget: BudgetRecord = {
    id: month,
    month,
    limitPaise,
    categoryLimits,
    createdAt: previous?.createdAt ?? time,
    updatedAt: time,
  };
  await db.budgets.put(budget);
  announceFinanceChange();
}

export async function createSavingsGoal(input: Omit<SavingsGoalRecord, 'id' | 'createdAt' | 'updatedAt'>) {
  assertAmount(input.targetPaise);
  if (!input.name.trim()) throw new Error('Enter a goal name.');
  const time = now();
  await db.savingsGoals.add({ ...input, name: input.name.trim(), id: id(), createdAt: time, updatedAt: time });
  announceFinanceChange();
}

export async function updateSavingsGoal(goal: SavingsGoalRecord) {
  assertAmount(goal.targetPaise);
  if (!goal.name.trim()) throw new Error('Enter a goal name.');
  await db.savingsGoals.put({ ...goal, name: goal.name.trim(), updatedAt: now() });
  announceFinanceChange();
}

export async function deleteSavingsGoal(goalId: string) {
  await db.transaction('rw', [db.wallets, db.savingsGoals, db.savingsTransactions], async () => {
    const goalMovements = await db.savingsTransactions.where('goalId').equals(goalId).toArray();
    for (const movement of goalMovements) {
      await changeWalletBalance(
        movement.walletId,
        movement.type === 'allocate' ? movement.amountPaise : -movement.amountPaise,
        true,
      );
    }
    await db.savingsTransactions.where('goalId').equals(goalId).delete();
    await db.savingsGoals.delete(goalId);
  });
  announceFinanceChange();
}

export async function moveSavings(input: {
  goalId: string;
  type: 'allocate' | 'withdraw';
  amountPaise: number;
  walletId: WalletId;
  date: string;
}) {
  assertAmount(input.amountPaise);
  await db.transaction('rw', [db.wallets, db.savingsGoals, db.savingsTransactions], async () => {
    if (!(await db.savingsGoals.get(input.goalId))) throw new Error('Savings goal was not found.');
    const movements = await db.savingsTransactions.where('goalId').equals(input.goalId).toArray();
    const savedPaise = movements.reduce((total, movement) => total + (movement.type === 'allocate' ? movement.amountPaise : -movement.amountPaise), 0);
    if (input.type === 'withdraw' && input.amountPaise > savedPaise) {
      throw new Error('You cannot withdraw more than this goal has saved.');
    }
    await changeWalletBalance(input.walletId, input.type === 'allocate' ? -input.amountPaise : input.amountPaise);
    const time = now();
    const movement: SavingsMovementRecord = { ...input, id: id(), createdAt: time, updatedAt: time };
    await db.savingsTransactions.add(movement);
  });
  announceFinanceChange();
}

export async function createBorrowLend(input: Omit<BorrowLendRecord, 'id' | 'pendingPaise' | 'createdAt' | 'updatedAt'>) {
  assertAmount(input.amountPaise);
  if (!input.person.trim()) throw new Error('Enter a person’s name.');
  await db.transaction('rw', [db.wallets, db.borrowLendRecords], async () => {
    if (input.direction === 'lent') await changeWalletBalance(input.walletId, -input.amountPaise);
    const time = now();
    await db.borrowLendRecords.add({
      ...input,
      person: input.person.trim(),
      pendingPaise: input.amountPaise,
      id: id(),
      createdAt: time,
      updatedAt: time,
    });
  });
  announceFinanceChange();
}

export async function deleteBorrowLendRecord(recordId: string): Promise<void> {
  await db.transaction('rw', [db.wallets, db.borrowLendRecords, db.repayments], async () => {
    const record = await db.borrowLendRecords.get(recordId);
    if (!record) throw new Error('This borrow/lend record no longer exists.');
    const repayments = await db.repayments.where('recordId').equals(recordId).toArray();
    if (record.direction === 'lent') {
      await changeWalletBalance(record.walletId, record.amountPaise, true);
    }
    for (const repayment of repayments) {
      await changeWalletBalance(
        repayment.walletId,
        record.direction === 'lent' ? -repayment.amountPaise : repayment.amountPaise,
        true,
      );
    }
    await db.repayments.where('recordId').equals(recordId).delete();
    await db.borrowLendRecords.delete(recordId);
  });
  announceFinanceChange();
}

export async function addRepayment(input: {
  recordId: string;
  amountPaise: number;
  date: string;
  walletId: WalletId;
}) {
  assertAmount(input.amountPaise);
  await db.transaction('rw', [db.wallets, db.borrowLendRecords, db.repayments], async () => {
    const record = await db.borrowLendRecords.get(input.recordId);
    if (!record) throw new Error('This borrow/lend record no longer exists.');
    if (input.amountPaise > record.pendingPaise) throw new Error('Repayment cannot exceed the pending amount.');
    await changeWalletBalance(input.walletId, record.direction === 'lent' ? input.amountPaise : -input.amountPaise);
    const time = now();
    const repayment: RepaymentRecord = { recordId: input.recordId, amountPaise: input.amountPaise, walletId: input.walletId, date: input.date, id: id(), createdAt: time, updatedAt: time };
    await db.repayments.add(repayment);
    await db.borrowLendRecords.update(input.recordId, {
      pendingPaise: record.pendingPaise - input.amountPaise,
      updatedAt: now(),
    });
  });
  announceFinanceChange();
}

export async function updateSettings(input: { theme?: 'dark' | 'light'; dateFormat?: 'DD/MM/YYYY' | 'MM/DD/YYYY'; notifications?: boolean }) {
  const settings = (await db.userSettings.get('preferences')) ?? {
    id: 'preferences',
    theme: 'dark' as const,
    dateFormat: 'DD/MM/YYYY' as const,
    notifications: true,
    createdAt: now(),
    updatedAt: now(),
  };
  await db.userSettings.put({ ...settings, ...input, updatedAt: now() });
  if (input.dateFormat) localStorage.setItem('moneta-date-format', input.dateFormat);
  announceFinanceChange();
}

export async function updateProfile(input: { fullName: string; email: string }) {
  const user = await db.users.get('local-user');
  if (!user) throw new Error('Local account was not found.');
  const email = input.email.trim().toLowerCase();
  const duplicate = await db.users.where('email').equals(email).first();
  if (duplicate && duplicate.id !== user.id) throw new Error('This email is already in use.');
  await db.users.put({ ...user, fullName: input.fullName.trim(), email, updatedAt: now() });
}

export async function clearFinancialData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.transactions, db.wallets, db.walletTransfers, db.budgets, db.savingsGoals, db.savingsTransactions, db.borrowLendRecords, db.repayments],
    async () => {
      await Promise.all([
        db.transactions.clear(),
        db.walletTransfers.clear(),
        db.budgets.clear(),
        db.savingsGoals.clear(),
        db.savingsTransactions.clear(),
        db.borrowLendRecords.clear(),
        db.repayments.clear(),
      ]);
      const time = now();
      await db.wallets.bulkPut([
        { id: 'cash', balancePaise: 0, createdAt: time, updatedAt: time },
        { id: 'upi', balancePaise: 0, createdAt: time, updatedAt: time },
      ]);
      const month = getMonthKey();
      await db.budgets.put({ id: month, month, limitPaise: 300_000, categoryLimits: {}, createdAt: time, updatedAt: time });
    },
  );
  announceFinanceChange();
}

export function announceFinanceChange(): void {
  window.dispatchEvent(new CustomEvent('finance:changed'));
}

export function getMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function sumTransactions(transactions: TransactionRecord[], type?: TransactionType): number {
  return transactions.reduce((sum, transaction) => sum + (type && transaction.type !== type ? 0 : transaction.amountPaise), 0);
}

export function balanceForWallet(wallets: WalletRecord[], walletId: WalletId): number {
  return wallets.find((wallet) => wallet.id === walletId)?.balancePaise ?? 0;
}
