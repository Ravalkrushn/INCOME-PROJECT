import Dexie, { type EntityTable } from 'dexie';
import type {
  BorrowLendRecord,
  BudgetRecord,
  CategoryRecord,
  RepaymentRecord,
  SavingsGoalRecord,
  SavingsMovementRecord,
  TransactionRecord,
  UserRecord,
  UserSettingsRecord,
  WalletRecord,
  WalletTransferRecord,
} from '../types';

class FinanceDatabase extends Dexie {
  users!: EntityTable<UserRecord, 'id'>;
  wallets!: EntityTable<WalletRecord, 'id'>;
  transactions!: EntityTable<TransactionRecord, 'id'>;
  walletTransfers!: EntityTable<WalletTransferRecord, 'id'>;
  budgets!: EntityTable<BudgetRecord, 'id'>;
  savingsGoals!: EntityTable<SavingsGoalRecord, 'id'>;
  savingsTransactions!: EntityTable<SavingsMovementRecord, 'id'>;
  borrowLendRecords!: EntityTable<BorrowLendRecord, 'id'>;
  repayments!: EntityTable<RepaymentRecord, 'id'>;
  categories!: EntityTable<CategoryRecord, 'id'>;
  userSettings!: EntityTable<UserSettingsRecord, 'id'>;

  constructor() {
    super('MonetaFinance');
    const schema = {
      users: 'id,&email',
      wallets: 'id',
      transactions: 'id,type,date,walletId,category,[type+date]',
      walletTransfers: 'id,date,fromWallet,toWallet',
      budgets: 'id,&month',
      savingsGoals: 'id,name',
      savingsTransactions: 'id,goalId,date,[goalId+date]',
      borrowLendRecords: 'id,direction,date,person',
      repayments: 'id,recordId,date,[recordId+date]',
      categories: 'id,type,name,&[type+name]',
      userSettings: 'id',
    };
    this.version(1).stores(schema);
    this.version(2).stores(schema).upgrade(async (transaction) => {
      const timestamp = new Date().toISOString();
      for (const tableName of Object.keys(schema)) {
        await transaction.table(tableName).toCollection().modify((record: Record<string, unknown>) => {
          const createdAt = typeof record.createdAt === 'string'
            ? record.createdAt
            : typeof record.updatedAt === 'string'
              ? record.updatedAt
              : timestamp;
          record.createdAt = createdAt;
          record.updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt : createdAt;
        });
      }
    });
    this.version(3).stores(schema).upgrade(async (transaction) => {
      const [wallets, records] = await Promise.all([
        transaction.table('wallets').toArray() as Promise<WalletRecord[]>,
        transaction.table('borrowLendRecords').toArray() as Promise<BorrowLendRecord[]>,
      ]);
      const borrowedPaise = new Map<WalletRecord['id'], number>();
      for (const record of records) {
        if (record.direction === 'borrowed') {
          borrowedPaise.set(record.walletId, (borrowedPaise.get(record.walletId) ?? 0) + record.amountPaise);
        }
      }
      await Promise.all([
        transaction.table('wallets').bulkPut(wallets.map((wallet) => ({
          ...wallet,
          balancePaise: wallet.balancePaise - (borrowedPaise.get(wallet.id) ?? 0),
        }))),
        transaction.table('repayments').toCollection().modify((repayment: RepaymentRecord) => {
          if (!repayment.walletId) {
            const record = records.find((item) => item.id === repayment.recordId);
            if (!record) throw new Error('A repayment is missing its borrow/lend record.');
            repayment.walletId = record.walletId;
          }
        }),
      ]);
    });
  }
}

export const db = new FinanceDatabase();
