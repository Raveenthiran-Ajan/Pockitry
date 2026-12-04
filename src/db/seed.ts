import { db, type Category } from './database';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'food', name: 'Food & Dining', type: 'expense', icon: 'utensils', color: '#F97316', isDefault: true },
  { id: 'transport', name: 'Transport', type: 'expense', icon: 'car', color: '#0284C7', isDefault: true },
  { id: 'housing', name: 'Housing & Bills', type: 'expense', icon: 'home', color: '#7C3AED', isDefault: true },
  { id: 'shopping', name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#EC4899', isDefault: true },
  { id: 'health', name: 'Health & Wellness', type: 'expense', icon: 'heart-pulse', color: '#10B981', isDefault: true },
  { id: 'entertainment', name: 'Entertainment', type: 'expense', icon: 'film', color: '#EAB308', isDefault: true },
  { id: 'education', name: 'Education & Work', type: 'expense', icon: 'book-open', color: '#6366F1', isDefault: true },
  { id: 'salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#059669', isDefault: true },
  { id: 'freelance', name: 'Freelance', type: 'income', icon: 'sparkles', color: '#0F766E', isDefault: true },
  { id: 'other-income', name: 'Other Income', type: 'income', icon: 'wallet', color: '#14B8A6', isDefault: true },
];

export async function seedDefaultCategories(): Promise<void> {
  const count = await db.categories.count();
  if (count === 0) {
    await db.categories.bulkAdd(DEFAULT_CATEGORIES);
  }
}
