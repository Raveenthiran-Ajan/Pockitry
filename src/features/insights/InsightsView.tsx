import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, FileSpreadsheet, FileText, PieChart as PieIcon, TrendingUp } from 'lucide-react';
import { db } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import {
  formatCurrency,
  formatDate,
  getMonthLabel,
  getTodayISO,
  shiftMonthKey,
} from '../../utils/formatters';
import { exportFinancialReportPDF, exportTransactionsCSV } from '../../db/backup';
import { PremiumDatePicker } from '../../components/ui/PremiumDatePicker';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

interface InsightsViewProps {
  monthKey: string;
}

export function InsightsView({ monthKey }: InsightsViewProps) {
  const { settings } = useSettings();
  const [period, setPeriod] = useState<Period>('monthly');
  const [exporting, setExporting] = useState(false);
  const [activeExport, setActiveExport] = useState<'csv' | 'pdf' | null>(null);
  const [exportStatus, setExportStatus] = useState('');

  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? [];

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const todayISO = getTodayISO();
  const currentYear = monthKey.slice(0, 4);

  const [customStart, setCustomStart] = useState(`${monthKey}-01`);
  const [customEnd, setCustomEnd] = useState(todayISO);

  const periodTxs = useMemo(() => {
    if (period === 'daily') {
      return transactions.filter((t) => t.date === todayISO);
    }
    if (period === 'weekly') {
      const now = new Date();
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 6);
      const startISO = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`;
      return transactions.filter((t) => t.date >= startISO && t.date <= todayISO);
    }
    if (period === 'monthly') {
      return transactions.filter((t) => t.date.startsWith(monthKey));
    }
    if (period === 'custom') {
      return transactions.filter((t) => {
        if (customStart && t.date < customStart) return false;
        if (customEnd && t.date > customEnd) return false;
        return true;
      });
    }
    return transactions.filter((t) => t.date.startsWith(currentYear));
  }, [transactions, period, todayISO, monthKey, currentYear, customStart, customEnd]);

  const { income, expense, netSavings, savingsRate } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of periodTxs) {
      if (tx.type === 'income') inc += tx.amount;
      else exp += tx.amount;
    }
    const net = inc - exp;
    const rate = inc > 0 ? Math.round((net / inc) * 100) : 0;
    return { income: inc, expense: exp, netSavings: net, savingsRate: rate };
  }, [periodTxs]);

  const categorySpending = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of periodTxs) {
      if (tx.type === 'expense') {
        totals.set(tx.categoryId, (totals.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }
    return Array.from(totals.entries())
      .map(([catId, amount]) => ({
        catId,
        category: categoryMap.get(catId),
        amount,
        percent: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [periodTxs, expense, categoryMap]);

  // 6-month spending trend
  const trendSeries = useMemo(() => {
    const keys = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonthKey(monthKey, d));
    const map = new Map(keys.map((k) => [k, { key: k, label: getMonthLabel(k).slice(0, 3), expense: 0 }]));
    for (const tx of transactions) {
      if (tx.type !== 'expense') continue;
      const bucket = map.get(tx.date.slice(0, 7));
      if (bucket) bucket.expense += tx.amount;
    }
    return Array.from(map.values());
  }, [transactions, monthKey]);

  const maxTrend = useMemo(() => Math.max(...trendSeries.map((d) => d.expense), 1), [trendSeries]);

  const totalGoalSaved = useMemo(
    () => goals.reduce((acc, g) => acc + g.currentAmount, 0),
    [goals],
  );

  // SVG Donut segments
  const donutSegments = useMemo(() => {
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return categorySpending.slice(0, 6).map((item) => {
      const dash = expense > 0 ? (item.amount / expense) * circumference : 0;
      const seg = {
        ...item,
        dash,
        offset,
        circumference,
      };
      offset += dash;
      return seg;
    });
  }, [categorySpending, expense]);

  const periodLabel =
    period === 'daily'
      ? 'Today'
      : period === 'weekly'
        ? 'Last 7 Days'
        : period === 'monthly'
          ? getMonthLabel(monthKey)
          : period === 'custom'
            ? `${customStart ? formatDate(customStart, settings.dateFormat) : 'Start'} – ${customEnd ? formatDate(customEnd, settings.dateFormat) : 'Today'}`
            : `Year ${currentYear}`;

  const handleExportCSV = async () => {
    setActiveExport('csv');
    setExporting(true);
    setExportStatus('');
    try {
      const filename = await exportTransactionsCSV(
        settings.currency,
        settings.dateFormat,
        period === 'custom' ? customStart : undefined,
        period === 'custom' ? customEnd : undefined,
      );
      setExportStatus(`Saved to Downloads: ${filename}`);
    } catch {
      setExportStatus('Could not export CSV file.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPDF = async () => {
    setActiveExport('pdf');
    setExporting(true);
    setExportStatus('');
    try {
      const filename = await exportFinancialReportPDF(
        settings.currency,
        settings.dateFormat,
        monthKey,
        period === 'custom' ? customStart : undefined,
        period === 'custom' ? customEnd : undefined,
      );
      setExportStatus(`Saved to Downloads: ${filename}`);
    } catch {
      setExportStatus('Could not export PDF statement.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Period Switcher */}
      <div className="grid grid-cols-5 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
        {(['daily', 'weekly', 'monthly', 'yearly', 'custom'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`py-2 rounded-xl text-[11.5px] sm:text-xs font-semibold capitalize transition cursor-pointer ${
              period === p
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Custom Date Range Pickers */}
      {period === 'custom' && (
        <div className="rounded-2xl p-3.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12.5px] font-semibold text-[var(--text-secondary)] mb-1">
              From Date
            </label>
            <PremiumDatePicker
              compact
              clearable
              label="From Date"
              placeholder="Start date"
              value={customStart}
              onChange={setCustomStart}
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
              value={customEnd}
              onChange={setCustomEnd}
            />
          </div>
        </div>
      )}

      {/* Top 2-Column Analytics Grid on Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Period Summary */}
        <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold">{periodLabel} Summary</h2>
          <span className="text-[12.5px] font-medium text-[var(--text-muted)]">
            {periodTxs.length} transactions
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)]">
            <p className="text-[12.5px] text-[var(--text-secondary)]">Income</p>
            <p className="font-display text-base font-bold text-[var(--status-income)] tabular-nums mt-0.5">
              {formatCurrency(income, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)]">
            <p className="text-[12.5px] text-[var(--text-secondary)]">Expenses</p>
            <p className="font-display text-base font-bold text-[var(--status-expense)] tabular-nums mt-0.5">
              {formatCurrency(expense, settings.currency)}
            </p>
          </div>
        </div>

        {/* Income vs Expense Ratio Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[12.5px] text-[var(--text-secondary)]">
            <span>Income vs. Expense</span>
            <span className="tabular-nums font-semibold">
              Net: {formatCurrency(netSavings, settings.currency)}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden flex">
            {income + expense > 0 && (
              <>
                <div
                  className="h-full bg-[var(--status-income)]"
                  style={{ width: `${Math.round((income / (income + expense)) * 100)}%` }}
                />
                <div
                  className="h-full bg-[var(--status-expense)]"
                  style={{ width: `${Math.round((expense / (income + expense)) * 100)}%` }}
                />
              </>
            )}
          </div>
        </div>
      </section>

      {/* Category-Wise Spending Donut Chart */}
      <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center gap-2">
          <PieIcon className="w-4 h-4 text-[var(--brand-primary)]" />
          <h2 className="font-display text-sm font-bold">Category-Wise Spending</h2>
        </div>

        {categorySpending.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-2">
            No expense data for {periodLabel.toLowerCase()}.
          </p>
        ) : (
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 100 100" className="w-24 h-24 shrink-0 -rotate-90">
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="var(--bg-surface-muted)"
                strokeWidth="12"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.catId}
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke={seg.category?.color ?? '#0F766E'}
                  strokeWidth="12"
                  strokeDasharray={`${seg.dash} ${seg.circumference}`}
                  strokeDashoffset={-seg.offset}
                />
              ))}
            </svg>

            <div className="flex-1 space-y-1.5 min-w-0">
              {categorySpending.slice(0, 5).map((item) => (
                <div key={item.catId} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.category?.color ?? '#0F766E' }}
                    />
                    <span className="truncate">{item.category?.name ?? 'Other'}</span>
                  </div>
                  <span className="font-semibold tabular-nums shrink-0">{item.percent}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      </div>

      {/* Bottom 2-Column Analytics Grid on Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Monthly Spending Trends */}
        <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[var(--brand-primary)]" />
          <h2 className="font-display text-sm font-bold">Monthly Spending Trend</h2>
        </div>

        <div className="grid grid-cols-6 gap-2 items-end h-24 pt-2">
          {trendSeries.map((item) => {
            const h = Math.max(4, Math.round((item.expense / maxTrend) * 68));
            return (
              <div key={item.key} className="flex flex-col items-center gap-1.5">
                <div
                  className="w-5 rounded-t-lg bg-[var(--brand-primary)] transition-all"
                  style={{ height: `${item.expense === 0 ? 4 : h}px`, opacity: item.expense === 0 ? 0.2 : 0.9 }}
                  title={formatCurrency(item.expense, settings.currency)}
                />
                <span className="text-[12.5px] text-[var(--text-muted)]">{item.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Savings Summary */}
      <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between">
        <div>
          <p className="text-xs text-[var(--text-secondary)]">Savings Summary ({periodLabel})</p>
          <p className="font-display text-lg font-bold tabular-nums mt-0.5">
            {formatCurrency(netSavings, settings.currency)}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
            Savings rate: {savingsRate}% • Goals saved: {formatCurrency(totalGoalSaved, settings.currency, true)}
          </p>
        </div>
      </section>
      </div>

      {/* Quick Export Actions */}
      <section className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center gap-2">
          <Download className="w-4 h-4 text-[var(--brand-primary)]" />
          <h2 className="font-display text-sm font-bold">Export Reports</h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportCSV}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 disabled:opacity-60 cursor-pointer ${
              activeExport === 'csv'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-90'
            }`}
          >
            <FileSpreadsheet
              className={`w-4 h-4 ${
                activeExport === 'csv' ? 'text-white' : 'text-[var(--brand-primary)]'
              }`}
            />
            {exporting && activeExport === 'csv' ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPDF}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 disabled:opacity-60 cursor-pointer ${
              activeExport === 'pdf'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-90'
            }`}
          >
            <FileText
              className={`w-4 h-4 ${
                activeExport === 'pdf' ? 'text-white' : 'text-[var(--brand-primary)]'
              }`}
            />
            {exporting && activeExport === 'pdf' ? 'Generating...' : 'Export PDF'}
          </button>
        </div>
        {exportStatus && (
          <p className="text-xs font-semibold text-[var(--brand-primary)] pt-0.5">
            {exportStatus}
          </p>
        )}
      </section>
    </div>
  );
}
