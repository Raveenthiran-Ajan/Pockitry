import Dexie, { type EntityTable } from 'dexie';

export interface Transaction {
  id?: number;
  type: 'expense' | 'income';
  amount: number;
  categoryId: string;
  note: string;
  date: string;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  isDefault: boolean;
}

export interface Budget {
  id?: number;
  categoryId: string;
  limit: number;
  month: string;
}

export interface SavingsGoal {
  id?: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  color: string;
  deadline?: string;
  createdAt: number;
}

export type InvestmentAssetType = 'shares' | 'gold' | 'land' | 'fd' | 'other';

export interface Investment {
  id?: number;
  assetType?: InvestmentAssetType;
  shareName: string;
  buyPrice: number;
  buyDate: string;
  buyShares: number;
  investedAmount: number;
  sellPrice?: number;
  sellDate?: string;
  sellShares?: number;
  soldAmount?: number;
  note?: string;
  createdAt: number;
}

export interface Loan {
  id?: number;
  type: 'borrowed' | 'lent';
  name: string;
  totalAmount: number;
  paidAmount: number;
  date: string;
  dueDate?: string;
  note?: string;
  createdAt: number;
}

class PockitryDatabase extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  goals!: EntityTable<SavingsGoal, 'id'>;
  investments!: EntityTable<Investment, 'id'>;
  loans!: EntityTable<Loan, 'id'>;

  constructor() {
    super('PockitryDB');
    this.version(1).stores({
      transactions: '++id, type, categoryId, date, createdAt',
      categories: 'id, type',
      budgets: '++id, categoryId, month',
      goals: '++id, createdAt',
    });
    this.version(2).stores({
      transactions: '++id, type, categoryId, date, createdAt',
      categories: 'id, type',
      budgets: '++id, categoryId, month',
      goals: '++id, createdAt',
      investments: '++id, shareName, buyDate, sellDate, createdAt',
    });
    this.version(3).stores({
      transactions: '++id, type, categoryId, date, createdAt',
      categories: 'id, type',
      budgets: '++id, categoryId, month',
      goals: '++id, createdAt',
      investments: '++id, shareName, buyDate, sellDate, createdAt',
      loans: '++id, type, date, dueDate, createdAt',
    });
  }
}

export const db = new PockitryDatabase();
