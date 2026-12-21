import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Check,
  CheckCheck,
  PiggyBank,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { db } from '../../db/database';
import { useSettings } from '../../hooks/useSettings';
import { formatCurrency, formatDate, getCurrentMonthKey, getMonthLabel } from '../../utils/formatters';

export interface AppAlert {
  id: string;
  level: 'danger' | 'warning' | 'info';
  title: string;
  message: string;
}

interface NotifStorageState {
  readIds: string[];
  dismissedIds: string[];
  sentNativeIds: string[];
}

const NOTIF_STORAGE_KEY = 'pockitry_notif_state_v1';

function loadNotifState(): NotifStorageState {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return { readIds: [], dismissedIds: [], sentNativeIds: [] };
    const parsed = JSON.parse(raw) as Partial<NotifStorageState>;
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
      sentNativeIds: Array.isArray(parsed.sentNativeIds) ? parsed.sentNativeIds : [],
    };
  } catch {
    return { readIds: [], dismissedIds: [], sentNativeIds: [] };
  }
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useNotificationCenter() {
  const { settings } = useSettings();
  const monthKey = getCurrentMonthKey();

  const [state, setState] = useState<NotifStorageState>(loadNotifState);

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.where('month').equals(monthKey).toArray(), [monthKey]) ?? [];
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? [];
  const loans = useLiveQuery(() => db.loans.toArray(), []) ?? [];

  const rawAlerts = useMemo(() => {
    const list: AppAlert[] = [];
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    let monthIncome = 0;
    let monthExpense = 0;
    const byCat = new Map<string, number>();

    for (const tx of transactions) {
      if (!tx.date.startsWith(monthKey)) continue;
      if (tx.type === 'income') {
        monthIncome += tx.amount;
      } else {
        monthExpense += tx.amount;
        byCat.set(tx.categoryId, (byCat.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }

    for (const b of budgets) {
      const spent = b.categoryId === 'overall' ? monthExpense : (byCat.get(b.categoryId) ?? 0);
      const pct = b.limit > 0 ? Math.round((spent / b.limit) * 100) : 0;
      const label = b.categoryId === 'overall' ? 'Overall Monthly Budget' : (catMap.get(b.categoryId) ?? b.categoryId);

      if (pct >= 100 && settings.notifications.budgetExceeded) {
        list.push({
          id: `exceeded-${b.id}-${monthKey}`,
          level: 'danger',
          title: `${label} Exceeded`,
          message: `You have spent ${formatCurrency(spent, settings.currency)} (${pct}%) of your ${formatCurrency(b.limit, settings.currency)} limit.`,
        });
      } else if (pct >= settings.budgetWarningPercent && pct < 100 && settings.notifications.budgetWarnings) {
        list.push({
          id: `warning-${b.id}-${monthKey}`,
          level: 'warning',
          title: `${label} Approaching Limit`,
          message: `You've used ${pct}% of your ${formatCurrency(b.limit, settings.currency)} budget.`,
        });
      }
    }

    if (settings.notifications.goalReminders) {
      const todayMs = Date.now();
      for (const g of goals) {
        const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
        if (pct >= 100) {
          list.push({
            id: `goal-done-${g.id}`,
            level: 'info',
            title: `Goal Reached: ${g.name}`,
            message: `Congratulations! You reached your ${formatCurrency(g.targetAmount, settings.currency)} target.`,
          });
          continue;
        }
        const daysLeft = g.deadline
          ? Math.ceil((new Date(`${g.deadline}T00:00:00`).getTime() - todayMs) / 86400000)
          : null;
        if (pct >= 50 || (daysLeft !== null && daysLeft <= 14)) {
          list.push({
            id: `goal-${g.id}-${pct >= 50 ? '50' : 'due'}`,
            level: daysLeft !== null && daysLeft < 0 ? 'warning' : 'info',
            title: `Savings Goal: ${g.name}`,
            message: `${pct}% complete • ${formatCurrency(g.targetAmount - g.currentAmount, settings.currency)} left to reach your target.`,
          });
        }
      }
    }

    // Only notify completed past periods (finished week, finished month, finished year) — never ongoing today/this-month entries
    if (settings.notifications.monthlySummary && transactions.length > 0) {
      const now = new Date();
      const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
      const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
      const prevWeekStart = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7);
      const prevWeekEnd = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 1);
      const prevWeekStartISO = toISODate(prevWeekStart);
      const prevWeekEndISO = toISODate(prevWeekEnd);

      const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prevMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;
      const prevYearKey = String(now.getFullYear() - 1);

      let weekInc = 0, weekExp = 0, hasWeek = false;
      let prevMonthInc = 0, prevMonthExp = 0, hasPrevMonth = false;
      let prevYearInc = 0, prevYearExp = 0, hasPrevYear = false;

      for (const tx of transactions) {
        if (tx.date >= prevWeekStartISO && tx.date <= prevWeekEndISO) {
          hasWeek = true;
          if (tx.type === 'income') weekInc += tx.amount;
          else weekExp += tx.amount;
        }
        if (tx.date.startsWith(prevMonthKey)) {
          hasPrevMonth = true;
          if (tx.type === 'income') prevMonthInc += tx.amount;
          else prevMonthExp += tx.amount;
        }
        if (tx.date.startsWith(`${prevYearKey}-`)) {
          hasPrevYear = true;
          if (tx.type === 'income') prevYearInc += tx.amount;
          else prevYearExp += tx.amount;
        }
      }

      if (hasWeek) {
        list.push({
          id: `week-summary-${prevWeekStartISO}`,
          level: 'info',
          title: `Weekly Summary (${formatDate(prevWeekStartISO, settings.dateFormat)} - ${formatDate(prevWeekEndISO, settings.dateFormat)})`,
          message: `Income: ${formatCurrency(weekInc, settings.currency)} • Expenses: ${formatCurrency(weekExp, settings.currency)} • Net: ${formatCurrency(weekInc - weekExp, settings.currency)}.`,
        });
      }

      if (hasPrevMonth) {
        list.push({
          id: `month-summary-${prevMonthKey}`,
          level: 'info',
          title: `${getMonthLabel(prevMonthKey)} Summary`,
          message: `Income: ${formatCurrency(prevMonthInc, settings.currency)} • Expenses: ${formatCurrency(prevMonthExp, settings.currency)} • Net: ${formatCurrency(prevMonthInc - prevMonthExp, settings.currency)}.`,
        });
      }

      if (hasPrevYear) {
        list.push({
          id: `year-summary-${prevYearKey}`,
          level: 'info',
          title: `${prevYearKey} Annual Summary`,
          message: `Income: ${formatCurrency(prevYearInc, settings.currency)} • Expenses: ${formatCurrency(prevYearExp, settings.currency)} • Net: ${formatCurrency(prevYearInc - prevYearExp, settings.currency)}.`,
        });
      }
    }

    // Loan due-date reminders (due within 7 days or overdue)
    if (settings.notifications.loanReminders) {
      const todayMs = Date.now();
      for (const loan of loans) {
        const remaining = Math.max(0, loan.totalAmount - loan.paidAmount);
        if (remaining <= 0 || !loan.dueDate) continue;
        const daysLeft = Math.ceil((new Date(`${loan.dueDate}T00:00:00`).getTime() - todayMs) / 86400000);
        if (daysLeft <= 7) {
          const who = loan.type === 'borrowed' ? `to ${loan.name}` : `from ${loan.name}`;
          list.push({
            id: `loan-due-${loan.id}-${loan.dueDate}`,
            level: daysLeft < 0 ? 'danger' : 'warning',
            title: daysLeft < 0 ? `Loan Overdue: ${loan.name}` : `Loan Due Soon: ${loan.name}`,
            message: `${formatCurrency(remaining, settings.currency)} remaining ${who} • Due ${formatDate(loan.dueDate, settings.dateFormat)}.`,
          });
        }
      }
    }

    return list;
  }, [transactions, categories, budgets, goals, loans, monthKey, settings]);

  const dismissedSet = useMemo(() => new Set(state.dismissedIds), [state.dismissedIds]);
  const readSet = useMemo(() => new Set(state.readIds), [state.readIds]);

  const alerts = useMemo(
    () => rawAlerts.filter((a) => !dismissedSet.has(a.id)),
    [rawAlerts, dismissedSet],
  );

  const unreadCount = useMemo(
    () => alerts.filter((a) => !readSet.has(a.id)).length,
    [alerts, readSet],
  );

  // Sync unread alerts to Android background alarm receiver & schedule daily check
  useEffect(() => {
    const unread = alerts.filter((a) => !readSet.has(a.id));
    const plugin = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            PockitryBars?: {
              syncPendingAlerts?: (opts: { alertsJson: string }) => Promise<{ synced: boolean }>;
              scheduleDailyCheck?: () => Promise<{ scheduled: boolean }>;
            };
          };
        };
      }
    ).Capacitor?.Plugins?.PockitryBars;

    if (plugin?.syncPendingAlerts) {
      Promise.resolve(plugin.syncPendingAlerts({ alertsJson: JSON.stringify(unread) })).catch(
        () => {},
      );
    } else if (plugin?.scheduleDailyCheck) {
      Promise.resolve(plugin.scheduleDailyCheck()).catch(() => {});
    }
  }, [alerts, readSet]);

  // Trigger real OS notifications outside the app once per new alert
  useEffect(() => {
    if (alerts.length === 0) return;
    const sentSet = new Set(state.sentNativeIds);
    const pending = alerts.filter((a) => !sentSet.has(a.id) && !readSet.has(a.id));
    if (pending.length === 0) return;

    const showNative = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            PockitryBars?: {
              showNotification?: (opts: {
                id: string;
                title: string;
                message: string;
                level: string;
              }) => Promise<{ shown: boolean }>;
            };
          };
        };
      }
    ).Capacitor?.Plugins?.PockitryBars?.showNotification;

    if (showNative) {
      for (const a of pending) {
        Promise.resolve(showNative({ id: a.id, title: a.title, message: a.message, level: a.level })).catch(
          () => {},
        );
      }
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            for (const a of pending) {
              reg
                .showNotification(a.title, {
                  body: a.message,
                  icon: '/icons/icon-192.webp',
                  badge: '/icons/icon-192.webp',
                  tag: a.id,
                })
                .catch(() => {});
            }
          })
          .catch(() => {});
      } else {
        for (const a of pending) {
          try {
            new Notification(a.title, { body: a.message, tag: a.id });
          } catch {
            // Ignore web notification errors
          }
        }
      }
    }

    setState((prev) => ({
      ...prev,
      sentNativeIds: Array.from(new Set([...prev.sentNativeIds, ...pending.map((a) => a.id)])),
    }));
  }, [alerts, state.sentNativeIds, readSet]);

  const markAsRead = useCallback((id: string) => {
    setState((prev) =>
      prev.readIds.includes(id) ? prev : { ...prev, readIds: [...prev.readIds, id] },
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      readIds: Array.from(new Set([...prev.readIds, ...alerts.map((a) => a.id)])),
    }));
  }, [alerts]);

  const dismissAlert = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      dismissedIds: prev.dismissedIds.includes(id) ? prev.dismissedIds : [...prev.dismissedIds, id],
    }));
  }, []);

  return {
    alerts,
    unreadCount,
    readSet,
    markAsRead,
    markAllAsRead,
    dismissAlert,
  };
}

function SwipeableNotificationCard({
  alert,
  isRead,
  onMarkRead,
  onDismiss,
}: {
  alert: AppAlert;
  isRead: boolean;
  onMarkRead: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [removing, setRemoving] = useState(false);
  const startXRef = useRef<number | null>(null);

  const Icon =
    alert.level === 'danger'
      ? ShieldAlert
      : alert.level === 'warning'
        ? AlertTriangle
        : alert.id.startsWith('goal-')
          ? PiggyBank
          : CalendarCheck;

  const tone =
    alert.level === 'danger'
      ? 'text-[var(--status-expense)] bg-[var(--status-expense)]/10'
      : alert.level === 'warning'
        ? 'text-[var(--status-warning)] bg-[var(--status-warning)]/10'
        : 'text-[var(--brand-primary)] bg-[var(--brand-soft)]/50';

  const triggerDelete = () => {
    setRemoving(true);
    setOffsetX(-420);
    setTimeout(() => {
      onDismiss(alert.id);
    }, 240);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    startXRef.current = e.clientX;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || startXRef.current === null) return;
    const delta = e.clientX - startXRef.current;
    // Only allow swiping left
    if (delta < 0) {
      setOffsetX(Math.max(delta, -140));
    } else {
      setOffsetX(0);
    }
  };

  const handlePointerEnd = () => {
    if (!dragging) return;
    setDragging(false);
    startXRef.current = null;
    if (offsetX <= -80) {
      triggerDelete();
    } else {
      setOffsetX(0);
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl transition-all duration-200 ${
        removing ? 'max-h-0 opacity-0 mb-0' : 'max-h-48 opacity-100'
      }`}
    >
      {/* Red Delete Background Layer (visible only while swiping) */}
      {(offsetX < -2 || removing) && (
        <div className="absolute inset-0 bg-[var(--status-expense)] rounded-2xl flex items-center justify-end px-5 text-white">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </div>
        </div>
      )}

      {/* Foreground Swipeable Card (always 100% opaque background) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
        className={`relative touch-pan-y select-none rounded-2xl p-3.5 border flex items-start gap-3 bg-[var(--bg-surface)] ${
          isRead
            ? 'border-[var(--border-subtle)]'
            : 'border-[var(--brand-primary)]/40 shadow-xs'
        }`}
      >
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tone} ${isRead ? 'opacity-65' : ''}`}>
          <Icon className="w-4 h-4" />
        </span>

        <div className={`flex-1 min-w-0 ${isRead ? 'opacity-70' : ''}`}>
          <div className="flex items-center gap-2">
            {!isRead && (
              <span className="w-2 h-2 rounded-full bg-[var(--brand-primary)] shrink-0" />
            )}
            <p className="text-sm font-semibold truncate">{alert.title}</p>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            {alert.message}
          </p>

          <div className="mt-2 flex items-center gap-3">
            {!isRead && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkRead(alert.id);
                }}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark as read
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerDelete();
              }}
              className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--text-muted)] hover:text-[var(--status-expense)] cursor-pointer ml-auto"
            >
              <Trash2 className="w-3 h-3" />
              Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface NotificationsViewProps {
  alerts: AppAlert[];
  unreadCount: number;
  readSet: Set<string>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDismiss: (id: string) => void;
}

export function NotificationsView({
  alerts,
  unreadCount,
  readSet,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
}: NotificationsViewProps) {
  return (
    <div className="space-y-4">
      {alerts.length === 0 ? (
        <div className="rounded-2xl p-8 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface-muted)] text-[var(--brand-primary)] mx-auto flex items-center justify-center">
            <Bell className="w-6 h-6" />
          </div>
          <p className="font-display text-sm font-semibold">No notifications</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Budget warnings, goal milestones, and monthly summaries will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Swipe left on any notification to delete
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs font-semibold text-[var(--brand-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          {alerts.map((alert) => (
            <SwipeableNotificationCard
              key={alert.id}
              alert={alert}
              isRead={readSet.has(alert.id)}
              onMarkRead={onMarkRead}
              onDismiss={onDismiss}
            />
          ))}
        </div>
      )}
    </div>
  );
}
