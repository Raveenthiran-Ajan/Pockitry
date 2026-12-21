import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  PiggyBank,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { db, type Transaction } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import {
  formatCurrency,
  getMonthLabel,
  getRelativeDateLabel,
  shiftMonthKey,
} from '../../utils/formatters';
import { CategoryIcon } from '../../utils/icons';
import { EmptyState } from '../../components/ui/EmptyState';
import { DualLineAreaChart } from '../../components/ui/TrendCharts';

interface DashboardViewProps {
  monthKey: string;
  onChangeMonth: (next: string) => void;
  onQuickAdd: (type: 'expense' | 'income', lockType?: boolean) => void;
  onSelectTransaction: (tx: Transaction) => void;
  onViewAllTransactions: () => void;
}

export function DashboardView({
  monthKey,
  onChangeMonth,
  onQuickAdd,
  onSelectTransaction,
  onViewAllTransactions,
}: DashboardViewProps) {
  const { settings } = useSettings();
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? [];
  const investments = useLiveQuery(() => db.investments.toArray(), []) ?? [];

  const categoryMap = useMemo(() => {
    return new Map(categories.map((c) => [c.id, c]));
  }, [categories]);

  const { totalGoalSaved, fundedGoals } = useMemo(() => {
    const funded = goals.filter((g) => g.currentAmount > 0);
    const total = funded.reduce((sum, g) => sum + g.currentAmount, 0);
    return { totalGoalSaved: total, fundedGoals: funded };
  }, [goals]);

  const { netInvestmentCashFlow, heldInvestedAmount, realizedProfit } = useMemo(() => {
    let cashFlow = 0;
    let held = 0;
    let profit = 0;
    for (const inv of investments) {
      const soldAmt = inv.soldAmount ?? 0;
      const hasSale = inv.sellShares !== undefined && inv.sellShares > 0 && inv.soldAmount !== undefined;
      cashFlow += soldAmt - inv.investedAmount;
      if (hasSale) {
        const effSold = Math.min(inv.sellShares!, inv.buyShares > 0 ? inv.buyShares : inv.sellShares!);
        const costOfSold = inv.buyShares > 0 ? (inv.investedAmount / inv.buyShares) * effSold : inv.investedAmount;
        profit += soldAmt - costOfSold;
        const remaining = Math.max(0, inv.buyShares - inv.sellShares!);
        if (remaining > 0 && inv.buyShares > 0) {
          held += (inv.investedAmount / inv.buyShares) * remaining;
        }
      } else {
        held += inv.investedAmount;
      }
    }
    return {
      netInvestmentCashFlow: Math.round(cashFlow * 100) / 100,
      heldInvestedAmount: Math.round(held * 100) / 100,
      realizedProfit: Math.round(profit * 100) / 100,
    };
  }, [investments]);

  const { totalBalance, monthIncome, monthExpense, monthlySavings, savingsRate } = useMemo(() => {
    let allIncome = 0;
    let allExpense = 0;
    let mInc = 0;
    let mExp = 0;

    for (const tx of transactions) {
      if (tx.type === 'income') {
        allIncome += tx.amount;
        if (tx.date.startsWith(monthKey)) mInc += tx.amount;
      } else {
        allExpense += tx.amount;
        if (tx.date.startsWith(monthKey)) mExp += tx.amount;
      }
    }

    const mSav = mInc - mExp;
    const rate = mInc > 0 ? Math.round((mSav / mInc) * 100) : 0;
    const invAdjustment = settings.syncInvestmentsWithBalance ? netInvestmentCashFlow : 0;

    return {
      totalBalance: allIncome - allExpense - totalGoalSaved + invAdjustment,
      monthIncome: mInc,
      monthExpense: mExp,
      monthlySavings: mSav,
      savingsRate: rate,
    };
  }, [transactions, monthKey, totalGoalSaved, settings.syncInvestmentsWithBalance, netInvestmentCashFlow]);

  const recentTransactions = useMemo(() => {
    return [...transactions]
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)))
      .slice(0, 5);
  }, [transactions]);

  // 6-month comparison data ending at monthKey
  const sixMonthSeries = useMemo(() => {
    const keys = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonthKey(monthKey, d));
    const map = new Map(keys.map((k) => [k, { key: k, label: getMonthLabel(k).slice(0, 3), income: 0, expense: 0 }]));

    for (const tx of transactions) {
      const mk = tx.date.slice(0, 7);
      const bucket = map.get(mk);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.income += tx.amount;
      else bucket.expense += tx.amount;
    }

    return Array.from(map.values());
  }, [transactions, monthKey]);

  // Expense category breakdown for selected month
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(monthKey)) {
        totals.set(tx.categoryId, (totals.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }
    return Array.from(totals.entries())
      .map(([catId, amount]) => ({
        category: categoryMap.get(catId),
        catId,
        amount,
        percent: monthExpense > 0 ? Math.round((amount / monthExpense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [transactions, monthKey, monthExpense, categoryMap]);

  return (
    <div className="space-y-4">
      {/* Month Switcher */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onChangeMonth(shiftMonthKey(monthKey, -1))}
          aria-label="Previous month"
          className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="font-display text-sm font-bold tracking-tight">
          {getMonthLabel(monthKey)}
        </span>
        <button
          type="button"
          onClick={() => onChangeMonth(shiftMonthKey(monthKey, 1))}
          aria-label="Next month"
          className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Top Desktop Grid: Hero Balance (8 cols) + Quick Actions (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Hero Balance Card */}
        <section className="lg:col-span-8 rounded-3xl p-5 md:p-6 bg-gradient-to-br from-[#0F766E] via-[#0D6B63] to-[#0B4F4A] text-white shadow-lg flex flex-col justify-between">
          <div>
            <span className="block text-xs font-medium uppercase tracking-wider text-white/80 mb-2">
              Total Available Balance
            </span>

            <p className="font-display text-3xl md:text-4xl font-extrabold tabular-nums tracking-tight">
              {formatCurrency(totalBalance, settings.currency)}
            </p>
          </div>

          <div>
            <div className="mt-4 pt-4 border-t border-white/15 grid grid-cols-3 gap-2">
              <div>
                <p className="text-[12.5px] text-white/75 flex items-center gap-1">
                  <ArrowDownLeft className="w-3 h-3 text-emerald-300" /> Income
                </p>
                <p className="font-semibold text-sm md:text-base tabular-nums mt-0.5">
                  {formatCurrency(monthIncome, settings.currency, true)}
                </p>
              </div>
              <div>
                <p className="text-[12.5px] text-white/75 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3 text-rose-300" /> Expenses
                </p>
                <p className="font-semibold text-sm md:text-base tabular-nums mt-0.5">
                  {formatCurrency(monthExpense, settings.currency, true)}
                </p>
              </div>
              <div>
                <p className="text-[12.5px] text-white/75 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-amber-300" /> Savings
                </p>
                <p className="font-semibold text-sm md:text-base tabular-nums mt-0.5">
                  {formatCurrency(monthlySavings, settings.currency, true)}
                </p>
              </div>
            </div>

            {monthIncome > 0 && (
              <div className="mt-3 text-[12.5px] text-white/80">
                Monthly savings rate:{' '}
                <span className="font-bold text-white">{savingsRate}%</span>
              </div>
            )}

            {totalGoalSaved > 0 && (
              <div className="mt-3 pt-3 border-t border-white/15 space-y-1.5">
                <div className="flex items-center justify-between text-[12.5px] text-white/85">
                  <span className="flex items-center gap-1.5 font-medium">
                    <PiggyBank className="w-3.5 h-3.5 text-teal-200" />
                    Added to Goals
                  </span>
                  <span className="font-bold text-white tabular-nums">
                    {formatCurrency(totalGoalSaved, settings.currency, true)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {fundedGoals.map((g) => (
                    <span
                      key={g.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/12 text-[11.5px] text-white/95 tabular-nums"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: g.color }}
                      />
                      <span>{g.name}:</span>
                      <span className="font-semibold">
                        {formatCurrency(g.currentAmount, settings.currency, true)}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {settings.syncInvestmentsWithBalance && investments.length > 0 && (
              <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-[12.5px] text-white/85">
                <span className="flex items-center gap-1.5 font-medium">
                  <TrendingUp className="w-3.5 h-3.5 text-teal-200" />
                  In Investments
                </span>
                <span className="font-bold text-white tabular-nums">
                  {formatCurrency(heldInvestedAmount, settings.currency, true)}
                  {realizedProfit !== 0 && (
                    <span className={`ml-1.5 font-semibold ${realizedProfit > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      ({realizedProfit > 0 ? '+' : ''}{formatCurrency(realizedProfit, settings.currency, true)})
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => onQuickAdd('expense', true)}
            className="py-3 px-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center gap-2 text-sm font-semibold text-[var(--status-expense)] hover:bg-[var(--bg-surface-muted)] active:scale-[0.98] transition cursor-pointer shadow-xs"
          >
            <span className="w-7 h-7 rounded-lg bg-[var(--status-expense)]/10 flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </span>
            Add Expense
          </button>

          <button
            type="button"
            onClick={() => onQuickAdd('income', true)}
            className="py-3 px-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center gap-2 text-sm font-semibold text-[var(--status-income)] hover:bg-[var(--bg-surface-muted)] active:scale-[0.98] transition cursor-pointer shadow-xs"
          >
            <span className="w-7 h-7 rounded-lg bg-[var(--status-income)]/10 flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </span>
            Add Income
          </button>
        </div>
      </div>

      {/* Charts 2-Column Grid on Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Monthly Income vs Expense Chart */}
        <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold">Income vs. Expense (6M)</h2>
          <div className="flex items-center gap-3 text-[12.5px] font-medium text-[var(--text-secondary)]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--status-income)]" /> Income
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--status-expense)]" /> Expense
            </span>
          </div>
        </div>

        <DualLineAreaChart
          data={sixMonthSeries}
          activeKey={monthKey}
          formatValue={(v) => formatCurrency(v, settings.currency, true)}
        />
      </section>

      {/* Expense Category Breakdown */}
      <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold">Spending Breakdown</h2>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {formatCurrency(monthExpense, settings.currency)}
          </span>
        </div>

        {categoryBreakdown.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-2">
            No expenses recorded for {getMonthLabel(monthKey)} yet.
          </p>
        ) : (
          <div className="space-y-3">
            {/* Stacked Bar */}
            <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden flex">
              {categoryBreakdown.map((item) => (
                <div
                  key={item.catId}
                  style={{
                    width: `${Math.max(item.percent, 4)}%`,
                    backgroundColor: item.category?.color ?? '#0F766E',
                  }}
                />
              ))}
            </div>

            {/* Category Rows */}
            <div className="space-y-2">
              {categoryBreakdown.map((item) => (
                <div key={item.catId} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.category?.color ?? '#0F766E' }}
                    />
                    <span className="font-medium">{item.category?.name ?? 'Other'}</span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-[var(--text-muted)]">{item.percent}%</span>
                    <span className="font-semibold">
                      {formatCurrency(item.amount, settings.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </section>
      </div>

      {/* Recent Transactions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-sm font-bold">Recent Transactions</h2>
          {transactions.length > 0 && (
            <button
              type="button"
              onClick={onViewAllTransactions}
              className="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
            >
              See All
            </button>
          )}
        </div>

        {recentTransactions.length === 0 ? (
          <EmptyState
            icon={<Wallet className="w-6 h-6" />}
            title="Start tracking with Pockitry"
            description="Tap Add Expense or Add Income above to log your first local transaction."
          />
        ) : (
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
            {recentTransactions.map((tx) => {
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
                        {cat?.name ?? 'Other'} • {getRelativeDateLabel(tx.date, settings.dateFormat)}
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
        )}
      </section>
    </div>
  );
}
