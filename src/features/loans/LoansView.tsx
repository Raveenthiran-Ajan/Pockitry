import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  HandCoins,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { db, type Loan } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import { formatCurrency, formatDate, getTodayISO } from '../../utils/formatters';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { EmptyState } from '../../components/ui/EmptyState';
import { PremiumDatePicker } from '../../components/ui/PremiumDatePicker';

interface LoansViewProps {
  addTrigger?: number;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function LoansView({ addTrigger = 0 }: LoansViewProps) {
  const { settings } = useSettings();
  const loans = useLiveQuery(() => db.loans.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const [filter, setFilter] = useState<'all' | 'borrowed' | 'lent'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Loan | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Payment sheet
  const [paymentLoan, setPaymentLoan] = useState<Loan | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentError, setPaymentError] = useState('');

  // Form fields
  const [loanType, setLoanType] = useState<'borrowed' | 'lent'>('borrowed');
  const [name, setName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearErr = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const summary = useMemo(() => {
    let borrowedRemaining = 0;
    let lentRemaining = 0;
    let borrowedCount = 0;
    let lentCount = 0;

    for (const loan of loans) {
      const rem = Math.max(0, loan.totalAmount - loan.paidAmount);
      if (loan.type === 'borrowed') {
        borrowedRemaining += rem;
        borrowedCount += 1;
      } else {
        lentRemaining += rem;
        lentCount += 1;
      }
    }

    return {
      borrowedRemaining: roundMoney(borrowedRemaining),
      lentRemaining: roundMoney(lentRemaining),
      net: roundMoney(lentRemaining - borrowedRemaining),
      borrowedCount,
      lentCount,
    };
  }, [loans]);

  const filteredLoans = useMemo(() => {
    if (filter === 'all') return loans;
    return loans.filter((l) => l.type === filter);
  }, [loans, filter]);

  const openModal = (loan?: Loan) => {
    setErrors({});
    setConfirmDeleteId(null);
    if (loan) {
      setEditing(loan);
      setLoanType(loan.type);
      setName(loan.name);
      setTotalAmount(String(loan.totalAmount));
      setPaidAmount(String(loan.paidAmount));
      setStartDate(loan.date);
      setDueDate(loan.dueDate ?? '');
      setNote(loan.note ?? '');
    } else {
      setEditing(null);
      setLoanType(filter === 'lent' ? 'lent' : 'borrowed');
      setName('');
      setTotalAmount('');
      setPaidAmount('0');
      setStartDate(getTodayISO());
      setDueDate('');
      setNote('');
    }
    setModalOpen(true);
  };

  useEffect(() => {
    if (addTrigger > 0) {
      openModal();
    }
  }, [addTrigger]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const trimmedName = name.trim();
    const total = parseFloat(totalAmount);
    const paid = paidAmount.trim() === '' ? 0 : parseFloat(paidAmount);

    if (!trimmedName) {
      nextErrors.name = 'Required';
    }
    if (Number.isNaN(total) || total <= 0) {
      nextErrors.totalAmount = 'Enter a valid amount';
    }
    if (Number.isNaN(paid) || paid < 0) {
      nextErrors.paidAmount = 'Cannot be negative';
    } else if (!nextErrors.totalAmount && paid > total) {
      nextErrors.paidAmount = 'Cannot exceed total';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    const payload: Omit<Loan, 'id'> = {
      type: loanType,
      name: trimmedName,
      totalAmount: roundMoney(total),
      paidAmount: roundMoney(paid),
      date: startDate || getTodayISO(),
      dueDate: dueDate || undefined,
      note: note.trim() || undefined,
      createdAt: editing?.createdAt ?? Date.now(),
    };

    if (editing?.id) {
      await db.loans.update(editing.id, payload);
    } else {
      await db.loans.add(payload);
    }
    setModalOpen(false);
  };

  const handleDelete = async (id: number) => {
    await db.loans.delete(id);
    setConfirmDeleteId(null);
    setModalOpen(false);
  };

  const openPaymentSheet = (loan: Loan) => {
    setPaymentLoan(loan);
    setPaymentAmount('');
    setPaymentError('');
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!paymentLoan?.id) return;
    const amt = parseFloat(paymentAmount);
    const remaining = Math.max(0, paymentLoan.totalAmount - paymentLoan.paidAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      setPaymentError('Please enter a valid payment amount.');
      return;
    }
    if (amt > remaining) {
      setPaymentError(`Amount exceeds remaining balance (${formatCurrency(remaining, settings.currency)}).`);
      return;
    }
    await db.loans.update(paymentLoan.id, {
      paidAmount: roundMoney(paymentLoan.paidAmount + amt),
    });
    setPaymentLoan(null);
    setPaymentAmount('');
    setPaymentError('');
  };

  return (
    <div className="space-y-4">
      {/* Loans Summary Card */}
      <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-soft)] text-[var(--brand-primary)] flex items-center justify-center">
              <HandCoins className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold">Loans &amp; Debts</h2>
              <p className="text-[12.5px] text-[var(--text-muted)]">
                {summary.borrowedCount} borrowed • {summary.lentCount} lent
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openModal()}
            className="px-3 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            Add Loan
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl p-3 bg-[var(--status-expense)]/10 text-[var(--status-expense)]">
            <p className="text-[11.5px] font-medium flex items-center gap-1 opacity-85">
              <ArrowUpRight className="w-3.5 h-3.5" /> You Owe
            </p>
            <p className="font-display text-sm font-bold tabular-nums mt-0.5">
              {formatCurrency(summary.borrowedRemaining, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[var(--status-income)]/10 text-[var(--status-income)]">
            <p className="text-[11.5px] font-medium flex items-center gap-1 opacity-85">
              <ArrowDownLeft className="w-3.5 h-3.5" /> Owed to You
            </p>
            <p className="font-display text-sm font-bold tabular-nums mt-0.5">
              {formatCurrency(summary.lentRemaining, settings.currency)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Pills */}
      {loans.length > 0 && (
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${loans.length})` },
              { id: 'borrowed', label: `Borrowed (${summary.borrowedCount})` },
              { id: 'lent', label: `Lent (${summary.lentCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                filter === item.id
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Loans List */}
      {filteredLoans.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="w-6 h-6" />}
          title={loans.length === 0 ? 'No loans tracked yet' : 'No matching loans'}
          description={
            loans.length === 0
              ? 'Keep track of money you borrowed or lent, record repayments, and get optional due-date reminders.'
              : 'Try switching the filter above to view your other records.'
          }
          action={
            loans.length === 0 ? (
              <button
                type="button"
                onClick={() => openModal()}
                className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer active:scale-95 transition"
              >
                Add First Loan
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredLoans.map((loan) => {
            const remaining = Math.max(0, roundMoney(loan.totalAmount - loan.paidAmount));
            const pct = loan.totalAmount > 0 ? Math.min(100, Math.round((loan.paidAmount / loan.totalAmount) * 100)) : 0;
            const settled = remaining <= 0;
            const isBorrowed = loan.type === 'borrowed';

            return (
              <article
                key={loan.id}
                className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold truncate">{loan.name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                          isBorrowed
                            ? 'bg-[var(--status-expense)]/12 text-[var(--status-expense)]'
                            : 'bg-[var(--status-income)]/12 text-[var(--status-income)]'
                        }`}
                      >
                        {isBorrowed ? 'Borrowed' : 'Lent'}
                      </span>
                      {settled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> Settled
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal(loan)}
                    aria-label={`Edit ${loan.name}`}
                    className="w-8 h-8 rounded-lg bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-secondary)]">
                      Paid: <strong className="text-[var(--text-primary)]">{formatCurrency(loan.paidAmount, settings.currency)}</strong>
                    </span>
                    <span className="font-bold text-[var(--brand-primary)]">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: settled
                          ? '#059669'
                          : isBorrowed
                            ? 'var(--status-expense)'
                            : 'var(--status-income)',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-muted)]">
                      Total: {formatCurrency(loan.totalAmount, settings.currency)}
                    </span>
                    <span className="font-semibold">
                      Left: {formatCurrency(remaining, settings.currency)}
                    </span>
                  </div>
                </div>

                {loan.dueDate && (
                  <p className="text-[11.5px] text-[var(--text-secondary)] flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                    Due: {formatDate(loan.dueDate, settings.dateFormat)}
                  </p>
                )}

                {loan.note && (
                  <p className="text-xs text-[var(--text-muted)] italic truncate">{loan.note}</p>
                )}

                {!settled && (
                  <button
                    type="button"
                    onClick={() => openPaymentSheet(loan)}
                    className="w-full py-2.5 rounded-xl bg-[var(--bg-surface-muted)] hover:opacity-90 text-xs font-semibold text-[var(--brand-primary)] cursor-pointer transition"
                  >
                    + Record Payment
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Loan Modal */}
      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Loan' : 'Add Loan'}
        subtitle="Track borrowed or lent money"
        footer={
          <div className="flex gap-2.5">
            {editing?.id &&
              (confirmDeleteId === editing.id ? (
                <button
                  type="button"
                  onClick={() => handleDelete(editing.id!)}
                  className="px-4 py-3 rounded-xl bg-[var(--status-expense)] text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(editing.id!)}
                  aria-label="Delete loan"
                  className="px-3.5 py-3 rounded-xl bg-[var(--status-expense)]/10 text-[var(--status-expense)] cursor-pointer flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ))}

            <button
              type="submit"
              form="loan-form"
              className="flex-1 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display text-sm font-bold shadow-sm cursor-pointer active:scale-[0.98] transition"
            >
              {editing ? 'Save Changes' : 'Save Loan'}
            </button>
          </div>
        }
      >
        <form id="loan-form" onSubmit={handleSave} className="space-y-4">
          {/* Borrowed / Lent Switch */}
          <div className="relative grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
            <div aria-hidden="true" className="absolute inset-y-1 left-1 right-1 pointer-events-none">
              <div
                className="h-full w-1/2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `translateX(${loanType === 'lent' ? 100 : 0}%)` }}
              >
                <div className="w-full h-full rounded-xl bg-[var(--bg-surface)] shadow-xs" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLoanType('borrowed')}
              className={`relative z-10 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                loanType === 'borrowed' ? 'text-[var(--status-expense)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              Borrowed (I Owe)
            </button>
            <button
              type="button"
              onClick={() => setLoanType('lent')}
              className={`relative z-10 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                loanType === 'lent' ? 'text-[var(--status-income)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              Lent (Owed to Me)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Person / Bank Name <span className="text-[var(--status-expense)]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearErr('name');
              }}
              placeholder="e.g., Commercial Bank, Kasun"
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border text-sm font-semibold focus:outline-none focus:border-[var(--brand-primary)] ${
                errors.name ? 'border-[var(--status-expense)]' : 'border-[var(--border-subtle)]'
              }`}
            />
            {errors.name && (
              <p className="text-[11px] font-semibold text-[var(--status-expense)] mt-1">{errors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                Total Amount <span className="text-[var(--status-expense)]">*</span>
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={totalAmount}
                onChange={(e) => {
                  setTotalAmount(e.target.value);
                  clearErr('totalAmount');
                }}
                placeholder="0.00"
                className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${
                  errors.totalAmount ? 'border-[var(--status-expense)]' : 'border-[var(--border-subtle)]'
                }`}
              />
              {errors.totalAmount && (
                <p className="text-[11px] font-semibold text-[var(--status-expense)] mt-1">{errors.totalAmount}</p>
              )}
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                Paid So Far
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={paidAmount}
                onChange={(e) => {
                  setPaidAmount(e.target.value);
                  clearErr('paidAmount');
                }}
                placeholder="0.00"
                className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] border text-sm tabular-nums focus:outline-none focus:border-[var(--brand-primary)] ${
                  errors.paidAmount ? 'border-[var(--status-expense)]' : 'border-[var(--border-subtle)]'
                }`}
              />
              {errors.paidAmount && (
                <p className="text-[11px] font-semibold text-[var(--status-expense)] mt-1">{errors.paidAmount}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                Start Date
              </label>
              <PremiumDatePicker value={startDate} onChange={setStartDate} label="Start Date" />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1">
                Due Date (Optional)
              </label>
              <PremiumDatePicker
                clearable
                placeholder="No due date"
                value={dueDate}
                onChange={setDueDate}
                label="Due Date"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="EMI note, purpose, or terms"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </form>
      </BottomSheet>

      {/* Record Payment Modal */}
      <BottomSheet
        open={paymentLoan !== null}
        onClose={() => setPaymentLoan(null)}
        title="Record Payment"
        subtitle={paymentLoan?.name}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {paymentLoan && (
            <p className="text-xs text-[var(--text-secondary)]">
              Remaining balance:{' '}
              <strong className="text-[var(--text-primary)] tabular-nums">
                {formatCurrency(Math.max(0, paymentLoan.totalAmount - paymentLoan.paidAmount), settings.currency)}
              </strong>
            </p>
          )}
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            autoFocus
            value={paymentAmount}
            onChange={(e) => {
              setPaymentAmount(e.target.value);
              setPaymentError('');
            }}
            placeholder="0.00"
            className="w-full px-3.5 py-3 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] font-display text-xl font-bold tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
          />
          {paymentError && (
            <p className="text-xs font-semibold text-[var(--status-expense)]">{paymentError}</p>
          )}
          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[var(--brand-primary)] text-white font-display text-sm font-semibold cursor-pointer"
          >
            Save Payment
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
