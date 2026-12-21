import { useEffect, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2, Plus, FileText } from 'lucide-react';
import { db, type Transaction } from '../../db/database';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { PremiumDatePicker } from '../../components/ui/PremiumDatePicker';
import { CategoryIcon } from '../../utils/icons';
import { CURRENCIES, getTodayISO } from '../../utils/formatters';
import { useSettings } from '../../hooks/useSettings';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  initialType?: 'expense' | 'income';
  lockType?: boolean;
  editingTransaction?: Transaction | null;
  onOpenCategories?: () => void;
}

export function TransactionModal({
  open,
  onClose,
  initialType = 'expense',
  lockType = false,
  editingTransaction = null,
  onOpenCategories,
}: TransactionModalProps) {
  const { settings } = useSettings();
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];

  const [type, setType] = useState<'expense' | 'income'>(initialType);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(String(editingTransaction.amount));
      setCategoryId(editingTransaction.categoryId);
      setDate(editingTransaction.date);
      setNote(editingTransaction.note ?? '');
    } else {
      setType(initialType);
      setAmount('');
      setDate(getTodayISO());
      setNote('');
      const firstCat = categories.find((c) => c.type === initialType);
      setCategoryId(firstCat?.id ?? '');
    }
  }, [open, editingTransaction, initialType]);

  useEffect(() => {
    if (!open) return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id ?? '');
    }
  }, [type, categories, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(amount);
    if (Number.isNaN(numeric) || numeric <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!categoryId) {
      setError('Please select a category.');
      return;
    }

    const payload: Transaction = {
      type,
      amount: Math.round(numeric * 100) / 100,
      categoryId,
      date: date || getTodayISO(),
      note: note.trim(),
      createdAt: editingTransaction?.createdAt ?? Date.now(),
    };

    if (editingTransaction?.id) {
      await db.transactions.update(editingTransaction.id, payload);
    } else {
      await db.transactions.add(payload);
    }
    onClose();
  };

  const handleDelete = async () => {
    if (editingTransaction?.id) {
      await db.transactions.delete(editingTransaction.id);
      onClose();
    }
  };

  const currencySymbol = CURRENCIES[settings.currency]?.symbol ?? 'Rs.';

  const sheetTitle = editingTransaction
    ? 'Edit Transaction'
    : lockType
      ? initialType === 'income'
        ? 'Add Income'
        : 'Add Expense'
      : 'New Transaction';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={sheetTitle}
      subtitle={
        lockType && !editingTransaction
          ? initialType === 'income'
            ? 'Record a new income entry'
            : 'Record a new expense entry'
          : 'Stored privately on your device'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Segmented Type Control (hidden when locked to Expense or Income) */}
        {(!lockType || editingTransaction) && (
          <div className="relative grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
            <div
              aria-hidden="true"
              className="absolute inset-y-1 left-1 right-1 pointer-events-none"
            >
              <div
                className="h-full w-1/2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `translateX(${type === 'income' ? 100 : 0}%)` }}
              >
                <div className="w-full h-full rounded-xl bg-[var(--bg-surface)] shadow-sm" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setType('expense')}
              className={`relative z-10 py-2.5 rounded-xl text-sm font-semibold transition-colors duration-200 cursor-pointer ${
                type === 'expense'
                  ? 'text-[var(--status-expense)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => setType('income')}
              className={`relative z-10 py-2.5 rounded-xl text-sm font-semibold transition-colors duration-200 cursor-pointer ${
                type === 'income'
                  ? 'text-[var(--status-income)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Income
            </button>
          </div>
        )}

        {/* Amount Input */}
        <div className="rounded-2xl p-4 bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
          <label className="block text-[12.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
            Amount ({settings.currency}) <span className="text-[var(--status-expense)]">*</span>
          </label>
          <div className="flex items-baseline gap-2">
            {settings.showCurrencySymbol && (
              <span className="font-display text-xl font-bold text-[var(--text-secondary)]">
                {currencySymbol}
              </span>
            )}
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              className="w-full bg-transparent font-display text-3xl font-bold tabular-nums outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        {/* Category Selector */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Category <span className="text-[var(--status-expense)]">*</span>
            </label>
            {onOpenCategories && (
              <button
                type="button"
                onClick={onOpenCategories}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Manage
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filteredCategories.map((cat) => {
              const selected = cat.id === categoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1.5 cursor-pointer ${
                    selected
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]/40 ring-1 ring-[var(--brand-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                    style={{ backgroundColor: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-medium leading-tight line-clamp-1">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date & Note (Horizontal 2-Col on Desktop) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Date
            </label>
            <PremiumDatePicker
              label="Transaction Date"
              value={date}
              onChange={setDate}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Description (optional)
              </label>
              <span className="text-[11.5px] text-[var(--text-muted)] tabular-nums">
                {note.length}/50
              </span>
            </div>
            <div className="relative flex items-center">
              <FileText className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                maxLength={50}
                placeholder={type === 'expense' ? 'e.g., Groceries, Coffee, Uber' : 'e.g., Monthly salary, Client project'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs font-medium text-[var(--status-expense)]">{error}</p>
        )}

        {/* Sticky Actions */}
        <div className="sticky -bottom-4 -mx-5 px-5 pt-3 pb-4 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-subtle)]/60 flex items-center gap-2.5">
          {editingTransaction?.id && (
            <button
              type="button"
              onClick={handleDelete}
              aria-label="Delete transaction"
              className="px-4 py-3 rounded-xl bg-[var(--status-expense)]/10 text-[var(--status-expense)] hover:bg-[var(--status-expense)]/20 font-semibold text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            className="flex-1 py-3.5 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display font-semibold text-sm shadow-md active:scale-[0.99] transition cursor-pointer"
          >
            {editingTransaction ? 'Save Changes' : `Save ${type === 'income' ? 'Income' : 'Expense'}`}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
