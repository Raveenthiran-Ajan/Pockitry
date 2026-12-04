import { Calendar, FileText, Pencil, Trash2, Tag } from 'lucide-react';
import type { Category, Transaction } from '../../db/database';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { CategoryIcon } from '../../utils/icons';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { useSettings } from '../../hooks/useSettings';

interface TransactionDetailModalProps {
  transaction: Transaction | null;
  category?: Category;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: number) => void;
}

export function TransactionDetailModal({
  transaction,
  category,
  onClose,
  onEdit,
  onDelete,
}: TransactionDetailModalProps) {
  const { settings } = useSettings();
  if (!transaction) return null;

  const isIncome = transaction.type === 'income';

  return (
    <BottomSheet
      open={Boolean(transaction)}
      onClose={onClose}
      title="Transaction Details"
    >
      <div className="space-y-5">
        {/* Amount Hero */}
        <div className="rounded-2xl p-5 bg-[var(--bg-surface-muted)] text-center space-y-2">
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white shadow-sm"
            style={{ backgroundColor: category?.color ?? '#0F766E' }}
          >
            <CategoryIcon name={category?.icon ?? 'tag'} className="w-6 h-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {isIncome ? 'Income' : 'Expense'}
          </p>
          <p
            className={`font-display text-3xl font-bold tabular-nums ${
              isIncome ? 'text-[var(--status-income)]' : 'text-[var(--status-expense)]'
            }`}
          >
            {isIncome ? '+' : '-'}
            {formatCurrency(transaction.amount, settings.currency)}
          </p>
        </div>

        {/* Metadata Rows */}
        <div className="space-y-3 rounded-2xl p-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <Tag className="w-4 h-4" /> Category
            </span>
            <span className="font-semibold">{category?.name ?? 'Uncategorized'}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <Calendar className="w-4 h-4" /> Date
            </span>
            <span className="font-semibold tabular-nums">
              {formatDate(transaction.date, settings.dateFormat)}
            </span>
          </div>
          <div className="flex items-start justify-between gap-4 text-sm">
            <span className="flex items-center gap-2 text-[var(--text-secondary)] shrink-0">
              <FileText className="w-4 h-4" /> Note
            </span>
            <span className="font-medium text-right break-words">
              {transaction.note || 'No description'}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2.5">
          {transaction.id && (
            <button
              type="button"
              onClick={() => {
                onDelete(transaction.id!);
                onClose();
              }}
              className="px-4 py-3 rounded-xl bg-[var(--status-expense)]/10 text-[var(--status-expense)] font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(transaction);
            }}
            className="flex-1 py-3 rounded-xl bg-[var(--brand-primary)] text-white font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
            Edit Transaction
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
