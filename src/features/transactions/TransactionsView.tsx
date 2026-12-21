import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpDown, Filter, Search, ListOrdered } from 'lucide-react';
import { db, type Transaction } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import { formatCurrency, getRelativeDateLabel } from '../../utils/formatters';
import { CategoryIcon } from '../../utils/icons';
import { EmptyState } from '../../components/ui/EmptyState';
import { PremiumSelect } from '../../components/ui/PremiumSelect';
import { PremiumDatePicker } from '../../components/ui/PremiumDatePicker';

interface TransactionsViewProps {
  onSelectTransaction: (tx: Transaction) => void;
  onQuickAdd: (type: 'expense' | 'income', lockType?: boolean) => void;
  typeFilter: 'all' | 'expense' | 'income';
  onTypeFilterChange: (next: 'all' | 'expense' | 'income') => void;
}

export function TransactionsView({
  onSelectTransaction,
  onQuickAdd,
  typeFilter,
  onTypeFilterChange,
}: TransactionsViewProps) {
  const { settings } = useSettings();
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
        if (startDate && tx.date < startDate) return false;
        if (endDate && tx.date > endDate) return false;
        if (q) {
          const catName = categoryMap.get(tx.categoryId)?.name.toLowerCase() ?? '';
          const noteMatch = tx.note.toLowerCase().includes(q);
          if (!noteMatch && !catName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = a.date === b.date ? a.createdAt - b.createdAt : a.date.localeCompare(b.date);
        return sortOrder === 'newest' ? -cmp : cmp;
      });
  }, [transactions, typeFilter, categoryFilter, startDate, endDate, search, sortOrder, categoryMap]);

  const grouped = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const group = map.get(tx.date) ?? [];
      group.push(tx);
      map.set(tx.date, group);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const summary = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') inc += tx.amount;
      else exp += tx.amount;
    }
    return { inc, exp };
  }, [filtered]);

  return (
    <div className="space-y-4">
      {/* Toolbar: Horizontal on Desktop */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        {/* Search + Filter/Sort */}
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              placeholder="Search notes or categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((p) => !p)}
            aria-label="Toggle filters"
            className={`w-11 h-11 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
              showFilters || categoryFilter !== 'all' || startDate || endDate
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            }`}
          >
            <Filter className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
            aria-label="Toggle sort order"
            title={sortOrder === 'newest' ? 'Newest first' : 'Oldest first'}
            className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer shrink-0"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
        </div>

        {/* Type Tabs with Smooth Sliding Pill */}
        <div className="relative grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface-muted)] md:w-72 shrink-0">
          <div
            aria-hidden="true"
            className="absolute inset-y-1 left-1 right-1 pointer-events-none"
          >
            <div
              className="h-full w-1/3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translateX(${
                  (['all', 'expense', 'income'].indexOf(typeFilter)) * 100
                }%)`,
              }}
            >
              <div className="w-full h-full rounded-xl bg-[var(--bg-surface)] shadow-xs" />
            </div>
          </div>
          {(['all', 'expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTypeFilterChange(t)}
              className={`relative z-10 py-2 rounded-xl text-xs font-semibold capitalize transition-colors duration-200 cursor-pointer ${
                typeFilter === t
                  ? t === 'expense'
                    ? 'text-[var(--status-expense)]'
                    : t === 'income'
                      ? 'text-[var(--status-income)]'
                      : 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {t === 'all' ? 'All' : t}
            </button>
          ))}
        </div>
      </div>

      {/* Expandable Category & Date Range Filters (Horizontal 3-Col on Desktop) */}
      {showFilters && (
        <div className="rounded-2xl p-3.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold text-[var(--text-secondary)] mb-1">
                Category
              </label>
              <PremiumSelect
                compact
                label="Filter by Category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...categories.map((cat) => ({
                    value: cat.id,
                    label: cat.name,
                    description: cat.type === 'income' ? 'Income' : 'Expense',
                    icon: (
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                      </span>
                    ),
                  })),
                ]}
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[var(--text-secondary)] mb-1">
                From Date
              </label>
              <PremiumDatePicker
                compact
                clearable
                label="From Date"
                placeholder="Start date"
                value={startDate}
                onChange={setStartDate}
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[var(--text-secondary)] mb-1">
                To Date
              </label>
              <PremiumDatePicker
                compact
                clearable
                label="To Date"
                placeholder="End date"
                value={endDate}
                onChange={setEndDate}
              />
            </div>
          </div>

          {(categoryFilter !== 'all' || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setStartDate('');
                setEndDate('');
              }}
              className="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Filtered Summary Strip */}
      {filtered.length > 0 && (
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs tabular-nums">
          <span className="text-[var(--text-secondary)]">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} ({sortOrder})
          </span>
          <div className="flex items-center gap-3 font-semibold">
            {typeFilter !== 'expense' && (
              <span className="text-[var(--status-income)]">
                +{formatCurrency(summary.inc, settings.currency, true)}
              </span>
            )}
            {typeFilter !== 'income' && (
              <span className="text-[var(--status-expense)]">
                -{formatCurrency(summary.exp, settings.currency, true)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Grouped Transaction List */}
      <div key={typeFilter} className="animate-tab-in">
      {grouped.length === 0 ? (
        <EmptyState
          icon={<ListOrdered className="w-6 h-6" />}
          title="No transactions found"
          description={
            transactions.length === 0
              ? 'Your ledger is empty. Add your first expense or income.'
              : 'Try adjusting your search or filter criteria.'
          }
          action={
            transactions.length === 0 ? (
              <button
                type="button"
                onClick={() =>
                  onQuickAdd(
                    typeFilter === 'income' ? 'income' : 'expense',
                    typeFilter !== 'all',
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
              >
                {typeFilter === 'income'
                  ? 'Add Income'
                  : typeFilter === 'expense'
                    ? 'Add Expense'
                    : 'Add Transaction'}
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {grouped.map(([dateKey, items]) => (
            <div key={dateKey} className="space-y-1.5">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] px-1">
                {getRelativeDateLabel(dateKey, settings.dateFormat)}
              </h3>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                {items.map((tx) => {
                  const cat = categoryMap.get(tx.categoryId);
                  const isIncome = tx.type === 'income';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onSelectTransaction(tx)}
                      className="w-full p-3.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-muted)]/60 transition text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: cat?.color ?? '#0F766E' }}
                        >
                          <CategoryIcon name={cat?.icon ?? 'tag'} className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">
                            {tx.note || cat?.name || 'Transaction'}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {cat?.name ?? 'Other'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-display text-sm font-bold tabular-nums shrink-0 ${
                          isIncome ? 'text-[var(--status-income)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatCurrency(tx.amount, settings.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
