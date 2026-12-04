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

class PockitryDatabase extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  goals!: EntityTable<SavingsGoal, 'id'>;

  constructor() {
    super('PockitryDB');
    this.version(1).stores({
      transactions: '++id, type, categoryId, date, createdAt',
      categories: 'id, type',
      budgets: '++id, categoryId, month',
      goals: '++id, createdAt',
    });
  }
}

export const db = new PockitryDatabase();
