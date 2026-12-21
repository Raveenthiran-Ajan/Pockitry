import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  PieChart as PieIcon,
  TrendingUp,
} from 'lucide-react';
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
import { SpendingAreaChart } from '../../components/ui/TrendCharts';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

interface InsightsViewProps {
  monthKey: string;
}

export function InsightsView({ monthKey }: InsightsViewProps) {
  const { settings } = useSettings();
  const [period, setPeriod] = useState<Period>('monthly');
  const [exporting, setExporting] = useState(false);
  const [activeExport, setActiveExport] = useState<'csv' | 'pdf' | null>(null);
  const [exportDone, setExportDone] = useState<'csv' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const triggerDownloadFeedback = (kind: 'csv' | 'pdf', message: string, isError = false) => {
    setExportError(isError);
    setExportStatus(message);
    setExportDone(isError ? null : kind);
    setToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
      setExportDone(null);
      setExportStatus('');
      setActiveExport(null);
    }, 3800);
  };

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

  const exportRange = useMemo((): { startDate?: string; endDate?: string; label: string } => {
    if (period === 'daily') {
      return {
        startDate: todayISO,
        endDate: todayISO,
        label: `Today (${formatDate(todayISO, settings.dateFormat)})`,
      };
    }
    if (period === 'weekly') {
      const start = new Date();
      start.setDate(start.getDate() - 6);
      const startISO = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      return {
        startDate: startISO,
        endDate: todayISO,
        label: `Last 7 Days (${formatDate(startISO, settings.dateFormat)} - ${formatDate(todayISO, settings.dateFormat)})`,
      };
    }
    if (period === 'monthly') {
      const [yStr, mStr] = monthKey.split('-');
      const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
      return {
        startDate: `${monthKey}-01`,
        endDate: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
        label: getMonthLabel(monthKey),
      };
    }
    if (period === 'yearly') {
      return {
        startDate: `${currentYear}-01-01`,
        endDate: `${currentYear}-12-31`,
        label: `Year ${currentYear}`,
      };
    }
    return {
      startDate: customStart || undefined,
      endDate: customEnd || undefined,
      label: `${customStart ? formatDate(customStart, settings.dateFormat) : 'Start'} - ${customEnd ? formatDate(customEnd, settings.dateFormat) : 'Today'}`,
    };
  }, [period, todayISO, monthKey, currentYear, customStart, customEnd, settings.dateFormat]);

  const periodLabel =
    period === 'daily'
      ? 'Today'
      : period === 'weekly'
        ? 'Last 7 Days'
        : period === 'monthly'
          ? getMonthLabel(monthKey)
          : period === 'custom'
            ? `${customStart ? formatDate(customStart, settings.dateFormat) : 'Start'} - ${customEnd ? formatDate(customEnd, settings.dateFormat) : 'Today'}`
            : `Year ${currentYear}`;

  const handleExportCSV = async () => {
    setActiveExport('csv');
    setExporting(true);
    setExportStatus('');
    setExportDone(null);
    try {
      const filename = await exportTransactionsCSV(
        settings.currency,
        settings.dateFormat,
        exportRange.startDate,
        exportRange.endDate,
        exportRange.label,
      );
      triggerDownloadFeedback('csv', `CSV downloaded: ${filename}`);
    } catch {
      triggerDownloadFeedback('csv', 'Could not export CSV file.', true);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPDF = async () => {
    setActiveExport('pdf');
    setExporting(true);
    setExportStatus('');
    setExportDone(null);
    try {
      const filename = await exportFinancialReportPDF(
        settings.currency,
        settings.dateFormat,
        monthKey,
        period === 'monthly' ? undefined : exportRange.startDate,
        period === 'monthly' ? undefined : exportRange.endDate,
        exportRange.label,
      );
      triggerDownloadFeedback('pdf', `PDF downloaded: ${filename}`);
    } catch {
      triggerDownloadFeedback('pdf', 'Could not export PDF statement.', true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Period Switcher with Smooth Sliding Pill */}
      <div className="relative grid grid-cols-5 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
        <div
          aria-hidden="true"
          className="absolute inset-y-1 left-1 right-1 pointer-events-none"
        >
          <div
            className="h-full w-1/5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: `translateX(${
                (['daily', 'weekly', 'monthly', 'yearly', 'custom'].indexOf(period)) * 100
              }%)`,
            }}
          >
            <div className="w-full h-full rounded-xl bg-[var(--bg-surface)] shadow-xs" />
          </div>
        </div>
        {(['daily', 'weekly', 'monthly', 'yearly', 'custom'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`relative z-10 py-2 rounded-xl text-[11.5px] sm:text-xs font-semibold capitalize transition-colors duration-200 cursor-pointer ${
              period === p
                ? 'text-[var(--text-primary)]'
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

        <SpendingAreaChart
          data={trendSeries}
          formatValue={(v) => formatCurrency(v, settings.currency, true)}
        />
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
      <section
        className={`rounded-2xl p-4 bg-[var(--bg-surface)] border space-y-2.5 transition-all duration-300 ${
          exportDone
            ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/25 shadow-md'
            : 'border-[var(--border-subtle)]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-[var(--brand-primary)]" />
              <h2 className="font-display text-sm font-bold">Export Reports</h2>
            </div>
            <p className="text-[11.5px] font-medium text-[var(--text-secondary)]">
              Report: <span className="font-semibold text-[var(--text-primary)]">{exportRange.label}</span> • {periodTxs.length} entries
            </p>
          </div>
          {exportDone && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand-primary)] text-[11px] font-bold shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {exportDone.toUpperCase()} Ready
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportCSV}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-60 cursor-pointer ${
              activeExport === 'csv'
                ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-90'
            } ${exportDone === 'csv' ? 'ring-2 ring-[var(--brand-primary)]/40 scale-[1.01]' : ''}`}
          >
            {exportDone === 'csv' ? (
              <CheckCircle2 className="w-4 h-4 text-white" />
            ) : (
              <FileSpreadsheet
                className={`w-4 h-4 ${
                  activeExport === 'csv' ? 'text-white' : 'text-[var(--brand-primary)]'
                }`}
              />
            )}
            {exporting && activeExport === 'csv'
              ? 'Exporting...'
              : exportDone === 'csv'
                ? 'CSV Downloaded!'
                : 'Export CSV'}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPDF}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-60 cursor-pointer ${
              activeExport === 'pdf'
                ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-90'
            } ${exportDone === 'pdf' ? 'ring-2 ring-[var(--brand-primary)]/40 scale-[1.01]' : ''}`}
          >
            {exportDone === 'pdf' ? (
              <CheckCircle2 className="w-4 h-4 text-white" />
            ) : (
              <FileText
                className={`w-4 h-4 ${
                  activeExport === 'pdf' ? 'text-white' : 'text-[var(--brand-primary)]'
                }`}
              />
            )}
            {exporting && activeExport === 'pdf'
              ? 'Generating...'
              : exportDone === 'pdf'
                ? 'PDF Downloaded!'
                : 'Export PDF'}
          </button>
        </div>
        {exportStatus && (
          <div
            className={`rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-semibold transition-all duration-200 ${
              exportError
                ? 'bg-[var(--status-expense)]/10 border border-[var(--status-expense)]/30 text-[var(--status-expense)]'
                : 'bg-[var(--brand-soft)]/70 border border-[var(--brand-primary)]/35 text-[var(--brand-primary)]'
            }`}
          >
            {exportError ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{exportStatus}</span>
          </div>
        )}
      </section>

      {toastVisible && exportStatus && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] rounded-2xl px-4 py-3 bg-[var(--bg-surface)] shadow-lg border flex items-center justify-between gap-3 ${
            exportError
              ? 'border-[var(--status-expense)]/40 text-[var(--status-expense)]'
              : 'border-[var(--brand-primary)]/50 text-[var(--brand-primary)]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {exportError ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <p className="text-xs font-semibold truncate">{exportStatus}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastVisible(false)}
            className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
}
