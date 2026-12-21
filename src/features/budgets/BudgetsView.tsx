import { useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { db, type Budget, type SavingsGoal } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import { formatCurrency, formatDate, getMonthLabel, shiftMonthKey } from '../../utils/formatters';
import { CATEGORY_COLORS, CategoryIcon } from '../../utils/icons';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { EmptyState } from '../../components/ui/EmptyState';
import { PremiumSelect } from '../../components/ui/PremiumSelect';
import { PremiumDatePicker } from '../../components/ui/PremiumDatePicker';
import { InvestmentsView } from '../investments/InvestmentsView';
import { LoansView } from '../loans/LoansView';

interface BudgetsViewProps {
  monthKey: string;
  onChangeMonth: (next: string) => void;
}

export function BudgetsView({ monthKey, onChangeMonth }: BudgetsViewProps) {
  const { settings } = useSettings();
  const [subTab, setSubTab] = useState<'budgets' | 'goals' | 'investments' | 'loans'>('budgets');
  const [invAddTrigger, setInvAddTrigger] = useState(0);
  const [loanAddTrigger, setLoanAddTrigger] = useState(0);

  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.where('month').equals(monthKey).toArray(), [monthKey]) ?? [];
  const goals = useLiveQuery(() => db.goals.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const investments = useLiveQuery(() => db.investments.toArray(), []) ?? [];

  // Budget Modal State
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetCatId, setBudgetCatId] = useState<string>('overall');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  // Goal Modal State
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalColor, setGoalColor] = useState(CATEGORY_COLORS[0]);

  // Add/Withdraw Goal Money Modal State
  const [depositGoal, setDepositGoal] = useState<SavingsGoal | null>(null);
  const [depositMode, setDepositMode] = useState<'add' | 'withdraw'>('add');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositError, setDepositError] = useState('');

  const availableBalance = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of transactions) {
      if (tx.type === 'income') inc += tx.amount;
      else exp += tx.amount;
    }
    const goalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
    const invNet = settings.syncInvestmentsWithBalance
      ? investments.reduce((sum, inv) => sum + (inv.soldAmount ?? 0) - inv.investedAmount, 0)
      : 0;
    return Math.round((inc - exp - goalSaved + invNet) * 100) / 100;
  }, [transactions, goals, investments, settings.syncInvestmentsWithBalance]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories],
  );
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const monthSpending = useMemo(() => {
    let total = 0;
    const byCategory = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(monthKey)) {
        total += tx.amount;
        byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }
    return { total, byCategory };
  }, [transactions, monthKey]);

  const overallBudget = budgets.find((b) => b.categoryId === 'overall');
  const categoryBudgets = budgets.filter((b) => b.categoryId !== 'overall');

  const openBudgetModal = (catId: string, existing?: Budget) => {
    setEditingBudget(existing ?? null);
    setBudgetCatId(catId);
    setBudgetLimit(existing ? String(existing.limit) : '');
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    const limit = parseFloat(budgetLimit);
    if (Number.isNaN(limit) || limit <= 0) return;

    const existing = editingBudget ?? budgets.find((b) => b.categoryId === budgetCatId);
    if (existing?.id) {
      await db.budgets.update(existing.id, { limit });
    } else {
      await db.budgets.add({
        categoryId: budgetCatId,
        limit,
        month: monthKey,
      });
    }
    setBudgetModalOpen(false);
  };

  const handleDeleteBudget = async (id?: number) => {
    if (!id) return;
    await db.budgets.delete(id);
    setBudgetModalOpen(false);
  };

  const openGoalModal = (goal?: SavingsGoal) => {
    setEditingGoal(goal ?? null);
    setGoalName(goal?.name ?? '');
    setGoalTarget(goal ? String(goal.targetAmount) : '');
    setGoalDeadline(goal?.deadline ?? '');
    setGoalColor(goal?.color ?? CATEGORY_COLORS[0]);
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    const target = parseFloat(goalTarget);
    if (!goalName.trim() || Number.isNaN(target) || target <= 0) return;

    if (editingGoal?.id) {
      await db.goals.update(editingGoal.id, {
        name: goalName.trim(),
        targetAmount: target,
        deadline: goalDeadline || undefined,
        color: goalColor,
      });
    } else {
      await db.goals.add({
        name: goalName.trim(),
        targetAmount: target,
        currentAmount: 0,
        color: goalColor,
        deadline: goalDeadline || undefined,
        createdAt: Date.now(),
      });
    }
    setGoalModalOpen(false);
  };

  const handleAddMoney = async (e: FormEvent) => {
    e.preventDefault();
    if (!depositGoal?.id) return;
    const amt = parseFloat(depositAmount);
    if (Number.isNaN(amt) || amt <= 0) return;

    if (depositMode === 'add') {
      if (amt > availableBalance) {
        setDepositError(`Not enough available balance (${formatCurrency(Math.max(0, availableBalance), settings.currency)}).`);
        return;
      }
      await db.goals.update(depositGoal.id, {
        currentAmount: Math.round((depositGoal.currentAmount + amt) * 100) / 100,
      });
    } else {
      if (amt > depositGoal.currentAmount) {
        setDepositError(`Cannot withdraw more than saved (${formatCurrency(depositGoal.currentAmount, settings.currency)}).`);
        return;
      }
      await db.goals.update(depositGoal.id, {
        currentAmount: Math.round(Math.max(0, depositGoal.currentAmount - amt) * 100) / 100,
      });
    }

    setDepositGoal(null);
    setDepositAmount('');
    setDepositError('');
  };

  const renderBudgetStatus = (spent: number, limit: number) => {
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const remaining = limit - spent;
    const isExceeded = pct >= 100;
    const isWarning = !isExceeded && pct >= settings.budgetWarningPercent;

    const barColor = isExceeded
      ? 'var(--status-expense)'
      : isWarning
        ? 'var(--status-warning)'
        : 'var(--brand-primary)';

    return { pct, remaining, isExceeded, isWarning, barColor };
  };

  return (
    <div className="space-y-4">
      {/* Segmented Sub-tab with Smooth Sliding Pill */}
      <div className="relative grid grid-cols-4 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
        <div
          aria-hidden="true"
          className="absolute inset-y-1 left-1 right-1 pointer-events-none"
        >
          <div
            className="h-full w-1/4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: `translateX(${
                (['budgets', 'goals', 'investments', 'loans'].indexOf(subTab)) * 100
              }%)`,
            }}
          >
            <div className="w-full h-full rounded-xl bg-[var(--bg-surface)] shadow-xs" />
          </div>
        </div>
        {(
          [
            { id: 'budgets', label: 'Budgets' },
            { id: 'goals', label: 'Goals' },
            { id: 'investments', label: 'Assets' },
            { id: 'loans', label: 'Loans' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`relative z-10 py-2.5 rounded-xl text-xs font-semibold transition-colors duration-200 cursor-pointer ${
              subTab === tab.id ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div key={subTab} className="animate-tab-in">
      {subTab === 'loans' ? (
        <LoansView addTrigger={loanAddTrigger} />
      ) : subTab === 'investments' ? (
        <InvestmentsView addTrigger={invAddTrigger} />
      ) : subTab === 'budgets' ? (
        <div className="space-y-4">
          {/* Month Switcher */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(monthKey, -1))}
              aria-label="Previous month"
              className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-bold">{getMonthLabel(monthKey)}</span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(monthKey, 1))}
              aria-label="Next month"
              className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Overall Monthly Budget Card */}
          <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-[var(--brand-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                  <Target className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold">Overall Monthly Budget</h2>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    Alert at {settings.budgetWarningPercent}% usage
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openBudgetModal('overall', overallBudget)}
                className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface-muted)] text-xs font-semibold text-[var(--brand-primary)] cursor-pointer"
              >
                {overallBudget ? 'Edit' : 'Set Limit'}
              </button>
            </div>

            {overallBudget ? (
              (() => {
                const st = renderBudgetStatus(monthSpending.total, overallBudget.limit);
                return (
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between text-xs tabular-nums">
                      <span>
                        Spent:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {formatCurrency(monthSpending.total, settings.currency)}
                        </strong>
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        of {formatCurrency(overallBudget.limit, settings.currency)} ({st.pct}%)
                      </span>
                    </div>

                    <div className="h-2.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(st.pct, 100)}%`, backgroundColor: st.barColor }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="font-semibold tabular-nums"
                        style={{ color: st.barColor }}
                      >
                        {st.remaining >= 0
                          ? `${formatCurrency(st.remaining, settings.currency)} remaining`
                          : `${formatCurrency(Math.abs(st.remaining), settings.currency)} over budget`}
                      </span>
                      {(st.isWarning || st.isExceeded) && (
                        <span
                          className="inline-flex items-center gap-1 font-semibold"
                          style={{ color: st.barColor }}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {st.isExceeded ? 'Exceeded' : 'Approaching limit'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Set a monthly spending cap to get automatic warnings before overspending.
              </p>
            )}
          </section>

          {/* Category Budgets */}
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-display text-sm font-bold">Category Budgets</h2>
            <button
              type="button"
              onClick={() => openBudgetModal(expenseCategories[0]?.id ?? 'food')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Budget
            </button>
          </div>

          {categoryBudgets.length === 0 ? (
            <EmptyState
              icon={<Target className="w-6 h-6" />}
              title="No category budgets yet"
              description="Assign monthly limits to categories like Food, Transport, or Shopping."
              action={
                <button
                  type="button"
                  onClick={() => openBudgetModal(expenseCategories[0]?.id ?? 'food')}
                  className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
                >
                  Set Category Budget
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {categoryBudgets.map((b) => {
                const cat = categoryMap.get(b.categoryId);
                const spent = monthSpending.byCategory.get(b.categoryId) ?? 0;
                const st = renderBudgetStatus(spent, b.limit);

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => openBudgetModal(b.categoryId, b)}
                    className="w-full text-left rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5 hover:bg-[var(--bg-surface-muted)]/40 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                          style={{ backgroundColor: cat?.color ?? '#0F766E' }}
                        >
                          <CategoryIcon name={cat?.icon ?? 'tag'} className="w-4 h-4" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold">{cat?.name ?? b.categoryId}</p>
                          <p className="text-[12.5px] text-[var(--text-muted)] tabular-nums">
                            {formatCurrency(spent, settings.currency)} / {formatCurrency(b.limit, settings.currency)}
                          </p>
                        </div>
                      </div>
                      <span
                        className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-full bg-[var(--bg-surface-muted)]"
                        style={{ color: st.barColor }}
                      >
                        {st.pct}%
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(st.pct, 100)}%`, backgroundColor: st.barColor }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="tabular-nums text-[var(--text-secondary)]">
                        {st.remaining >= 0
                          ? `${formatCurrency(st.remaining, settings.currency)} left`
                          : `${formatCurrency(Math.abs(st.remaining), settings.currency)} over`}
                      </span>
                      {st.isExceeded && (
                        <span className="font-semibold text-[var(--status-expense)]">Budget Exceeded</span>
                      )}
                      {st.isWarning && (
                        <span className="font-semibold text-[var(--status-warning)]">Approaching Limit</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Savings Goals Tab */
        <div className="space-y-4">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-display text-sm font-bold">Your Savings Goals</h2>
            <button
              type="button"
              onClick={() => openGoalModal()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Goal
            </button>
          </div>

          {goals.length === 0 ? (
            <EmptyState
              icon={<PiggyBank className="w-6 h-6" />}
              title="Create your first savings goal"
              description="Save for an emergency fund, vacation, or new gadget and track every milestone."
              action={
                <button
                  type="button"
                  onClick={() => openGoalModal()}
                  className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
                >
                  Create Savings Goal
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {goals.map((goal) => {
                const pct =
                  goal.targetAmount > 0
                    ? Math.round((goal.currentAmount / goal.targetAmount) * 100)
                    : 0;
                const achieved = pct >= 100;

                return (
                  <div
                    key={goal.id}
                    className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: goal.color }}
                        >
                          {achieved ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : (
                            <PiggyBank className="w-5 h-5" />
                          )}
                        </span>
                        <div>
                          <h3 className="font-display text-sm font-bold">{goal.name}</h3>
                          <p className="text-[12.5px] text-[var(--text-muted)]">
                            {goal.deadline
                              ? `Target by ${formatDate(goal.deadline, settings.dateFormat)}`
                              : 'Flexible timeline'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openGoalModal(goal)}
                          aria-label={`Edit ${goal.name}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => goal.id && db.goals.delete(goal.id)}
                          aria-label={`Delete ${goal.name}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--status-expense)] hover:bg-[var(--status-expense)]/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs tabular-nums">
                        <span className="font-semibold">
                          {formatCurrency(goal.currentAmount, settings.currency)}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          of {formatCurrency(goal.targetAmount, settings.currency)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(pct, 100)}%`,
                            backgroundColor: achieved ? 'var(--status-income)' : goal.color,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      {achieved ? (
                        <span className="text-xs font-semibold text-[var(--status-income)] flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Goal Achieved!
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {formatCurrency(Math.max(0, goal.targetAmount - goal.currentAmount), settings.currency)} to go
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setDepositGoal(goal);
                          setDepositMode('add');
                          setDepositAmount('');
                          setDepositError('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
                      >
                        + Add Money
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>

      {/* Set/Edit Budget Modal */}
      <BottomSheet
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        title={budgetCatId === 'overall' ? 'Overall Monthly Budget' : 'Category Budget'}
        subtitle={getMonthLabel(monthKey)}
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          {budgetCatId !== 'overall' && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Category
              </label>
              <PremiumSelect
                label="Select Category"
                disabled={Boolean(editingBudget)}
                value={budgetCatId}
                onChange={setBudgetCatId}
                options={expenseCategories.map((c) => ({
                  value: c.id,
                  label: c.name,
                  icon: (
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                      style={{ backgroundColor: c.color }}
                    >
                      <CategoryIcon name={c.icon} className="w-3.5 h-3.5" />
                    </span>
                  ),
                }))}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Monthly Limit ({settings.currency})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="1"
              required
              placeholder="0.00"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              autoFocus
              className="w-full px-3.5 py-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] font-display text-xl font-bold tabular-nums outline-none"
            />
          </div>

          <div className="flex gap-2 pt-2">
            {editingBudget?.id && (
              <button
                type="button"
                onClick={() => handleDeleteBudget(editingBudget.id)}
                className="px-4 py-3 rounded-xl bg-[var(--status-expense)]/10 text-[var(--status-expense)] text-sm font-semibold cursor-pointer"
              >
                Delete
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-[var(--brand-primary)] text-white font-display text-sm font-semibold cursor-pointer"
            >
              Save Budget
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Create/Edit Savings Goal Modal */}
      <BottomSheet
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Goal Name
            </label>
            <input
              type="text"
              required
              maxLength={40}
              placeholder="e.g., Emergency Fund, New Laptop"
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Target Amount ({settings.currency})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="1"
              required
              placeholder="0.00"
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] font-display text-lg font-bold tabular-nums outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Target Date (optional)
            </label>
            <PremiumDatePicker
              clearable
              label="Goal Target Date"
              placeholder="Flexible timeline"
              value={goalDeadline}
              onChange={setGoalDeadline}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Accent Color
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.slice(0, 6).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setGoalColor(c)}
                  className={`w-8 h-8 rounded-full cursor-pointer ${
                    goalColor === c ? 'ring-2 ring-offset-2 ring-[var(--brand-primary)]' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[var(--brand-primary)] text-white font-display text-sm font-semibold cursor-pointer"
          >
            {editingGoal ? 'Update Goal' : 'Create Goal'}
          </button>
        </form>
      </BottomSheet>

      {/* Add / Withdraw Goal Money Modal */}
      <BottomSheet
        open={Boolean(depositGoal)}
        onClose={() => setDepositGoal(null)}
        title={depositMode === 'add' ? `Add to ${depositGoal?.name ?? 'Goal'}` : `Withdraw from ${depositGoal?.name ?? 'Goal'}`}
      >
        <form onSubmit={handleAddMoney} className="space-y-4">
          {depositGoal && depositGoal.currentAmount > 0 && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-surface-muted)]">
              <button
                type="button"
                onClick={() => {
                  setDepositMode('add');
                  setDepositError('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  depositMode === 'add'
                    ? 'bg-[var(--bg-surface)] text-[var(--brand-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Add to Goal
              </button>
              <button
                type="button"
                onClick={() => {
                  setDepositMode('withdraw');
                  setDepositError('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  depositMode === 'withdraw'
                    ? 'bg-[var(--bg-surface)] text-[var(--status-expense)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Withdraw
              </button>
            </div>
          )}

          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] text-xs tabular-nums">
            <span className="text-[var(--text-secondary)]">
              {depositMode === 'add' ? 'Available Balance' : 'Saved in Goal'}
            </span>
            <span className="font-bold text-[var(--text-primary)]">
              {formatCurrency(
                depositMode === 'add' ? Math.max(0, availableBalance) : (depositGoal?.currentAmount ?? 0),
                settings.currency,
              )}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              {depositMode === 'add' ? `Amount to Add (${settings.currency})` : `Amount to Withdraw (${settings.currency})`}
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={depositAmount}
              onChange={(e) => {
                setDepositAmount(e.target.value);
                setDepositError('');
              }}
              autoFocus
              className="w-full px-3.5 py-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] font-display text-2xl font-bold tabular-nums outline-none"
            />
          </div>

          {depositError && (
            <p className="text-xs font-semibold text-[var(--status-expense)]">
              {depositError}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[var(--brand-primary)] text-white font-display text-sm font-semibold cursor-pointer"
          >
            {depositMode === 'add' ? 'Add to Goal' : 'Return to Available Balance'}
          </button>
        </form>
      </BottomSheet>

      {/* Sticky Add Button (adapts to Budgets / Goals / Assets / Loans) */}
      <div className="fixed bottom-[66px] inset-x-0 px-4 flex justify-end pointer-events-none z-20 md:bottom-8 md:right-8 md:left-auto animate-tab-in">
        <button
          type="button"
          onClick={() => {
            if (subTab === 'budgets') {
              const firstUnusedCat = expenseCategories.find(
                (c) => !categoryBudgets.some((b) => b.categoryId === c.id),
              );
              openBudgetModal(!overallBudget ? 'overall' : (firstUnusedCat?.id ?? expenseCategories[0]?.id ?? 'overall'));
            } else if (subTab === 'goals') {
              openGoalModal();
            } else if (subTab === 'investments') {
              setInvAddTrigger((n) => n + 1);
            } else {
              setLoanAddTrigger((n) => n + 1);
            }
          }}
          aria-label={
            subTab === 'budgets'
              ? 'Add budget'
              : subTab === 'goals'
                ? 'Add savings goal'
                : subTab === 'investments'
                  ? 'Add investment'
                  : 'Add loan'
          }
          title={
            subTab === 'budgets'
              ? 'Add Budget'
              : subTab === 'goals'
                ? 'New Goal'
                : subTab === 'investments'
                  ? 'Add Asset'
                  : 'Add Loan'
          }
          className="pointer-events-auto w-12 h-12 rounded-2xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white flex items-center justify-center shadow-[0_8px_20px_-4px_rgba(15,118,110,0.45)] active:scale-95 transition-transform duration-150 cursor-pointer"
        >
          <Plus className="w-6 h-6" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
