export type WalletId = 'cash' | 'upi';
export type TransactionType = 'income' | 'expense';

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  firebaseUid?: string;
  passwordHash?: string;
  salt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
}

export interface WalletRecord {
  id: WalletId;
  balancePaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  type: TransactionType;
  amountPaise: number;
  title: string;
  category: string;
  walletId: WalletId;
  date: string;
  time: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface WalletTransferRecord {
  id: string;
  fromWallet: WalletId;
  toWallet: WalletId;
  amountPaise: number;
  date: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRecord {
  id: string;
  month: string;
  limitPaise: number;
  categoryLimits: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsGoalRecord {
  id: string;
  name: string;
  targetPaise: number;
  targetDate: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsMovementRecord {
  id: string;
  goalId: string;
  type: 'allocate' | 'withdraw';
  amountPaise: number;
  walletId: WalletId;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface BorrowLendRecord {
  id: string;
  direction: 'lent' | 'borrowed';
  person: string;
  amountPaise: number;
  pendingPaise: number;
  walletId: WalletId;
  date: string;
  purpose: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface RepaymentRecord {
  id: string;
  recordId: string;
  amountPaise: number;
  walletId: WalletId;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  type: TransactionType;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettingsRecord {
  id: string;
  theme: 'dark' | 'light';
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY';
  notifications: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceSnapshot {
  wallets: WalletRecord[];
  transactions: TransactionRecord[];
  transfers: WalletTransferRecord[];
  budgets: BudgetRecord[];
  goals: SavingsGoalRecord[];
  savingsMovements: SavingsMovementRecord[];
  borrowLend: BorrowLendRecord[];
  repayments: RepaymentRecord[];
  settings: UserSettingsRecord | undefined;
}

export const INCOME_CATEGORIES = ['Father', 'Personal', 'Other'];
export const EXPENSE_CATEGORIES = [
  'Food & Snacks',
  'Transportation',
  'BRTS',
  'Auto / Rickshaw',
  'College',
  'Shopping',
  'Mobile Recharge',
  'Personal Care',
  'Entertainment',
  'Friends & Outings',
  'Other',
];
