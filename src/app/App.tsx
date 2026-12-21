import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Bell,
  Home,
  ListOrdered,
  PieChart,
  Plus,
  Settings,
  Target,
  Wallet,
} from 'lucide-react';
import { db, type Transaction } from '../db/database';
import { seedDefaultCategories } from '../db/seed';
import {
  applyBrowserSyncPayload,
  hasExistingLocalData,
  parseBrowserSyncHash,
  type BackupPayload,
} from '../db/backup';
import { getCurrentMonthKey } from '../utils/formatters';
import { DashboardView } from '../features/dashboard/DashboardView';
import { TransactionsView } from '../features/transactions/TransactionsView';
import { BudgetsView } from '../features/budgets/BudgetsView';
import { InsightsView } from '../features/insights/InsightsView';
import { SettingsView } from '../features/settings/SettingsView';
import { NotificationsView, useNotificationCenter } from '../features/notifications/NotificationsView';
import { TransactionModal } from '../features/transactions/TransactionModal';
import { TransactionDetailModal } from '../features/transactions/TransactionDetailModal';
import { CategoryManagerModal } from '../features/categories/CategoryManagerModal';
import { OnboardingView } from '../features/onboarding/OnboardingView';
import { BottomSheet } from '../components/ui/BottomSheet';
import { useBackHandler } from '../hooks/useBackHandler';

type Tab = 'home' | 'transactions' | 'budgets' | 'insights' | 'settings';

export function App() {
  const [onboarded, setOnboarded] = useState<boolean>(() => {
    return localStorage.getItem('pockitry_onboarded_v1') === 'true';
  });
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [showNotifications, setShowNotifications] = useState(false);
  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());

  // Modals
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<'expense' | 'income'>('expense');
  const [txModalLockType, setTxModalLockType] = useState(false);
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [planSubTab, setPlanSubTab] = useState<'budgets' | 'goals' | 'investments' | 'loans'>('budgets');
  const [planAddTrigger, setPlanAddTrigger] = useState(0);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [pendingSyncPayload, setPendingSyncPayload] = useState<BackupPayload | null>(null);
  const [syncNotice, setSyncNotice] = useState<string>(() => {
    try {
      const msg = sessionStorage.getItem('pockitry_sync_flash') ?? '';
      if (msg) sessionStorage.removeItem('pockitry_sync_flash');
      return msg;
    } catch {
      return '';
    }
  });

  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const {
    alerts,
    unreadCount,
    readSet,
    markAsRead,
    markAllAsRead,
    dismissAlert,
  } = useNotificationCenter();

  useEffect(() => {
    seedDefaultCategories();
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#sync=')) return;

    // Strip the payload from the URL immediately so it stays out of history/reloads
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);

    let cancelled = false;
    (async () => {
      try {
        const payload = await parseBrowserSyncHash(hash);
        if (!payload || cancelled) return;

        const hasData = await hasExistingLocalData();
        if (hasData) {
          setPendingSyncPayload(payload);
          return;
        }

        const res = await applyBrowserSyncPayload(payload);
        try {
          sessionStorage.setItem(
            'pockitry_sync_flash',
            `Synced ${res.count} transactions from your Pockitry app.`,
          );
        } catch {
          // Ignore sessionStorage errors
        }
        window.location.reload();
      } catch {
        if (!cancelled) {
          setSyncNotice('Could not read sync link. Please generate a new one from the app.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const confirmReplaceWithSync = async () => {
    if (!pendingSyncPayload) return;
    const res = await applyBrowserSyncPayload(pendingSyncPayload);
    setPendingSyncPayload(null);
    try {
      sessionStorage.setItem(
        'pockitry_sync_flash',
        `Synced ${res.count} transactions from your Pockitry app.`,
      );
    } catch {
      // Ignore sessionStorage errors
    }
    window.location.reload();
  };

  const openQuickAdd = (type: 'expense' | 'income' = 'expense', lockType = false) => {
    setEditingTx(null);
    setTxModalType(type);
    setTxModalLockType(lockType);
    setTxModalOpen(true);
  };

  const handleFloatingAdd = () => {
    if (activeTab === 'budgets') {
      setPlanAddTrigger((n) => n + 1);
      return;
    }
    if (activeTab === 'transactions') {
      if (ledgerTypeFilter === 'expense') {
        openQuickAdd('expense', true);
      } else if (ledgerTypeFilter === 'income') {
        openQuickAdd('income', true);
      } else {
        openQuickAdd('expense', false);
      }
    } else {
      openQuickAdd('expense', false);
    }
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setTxModalLockType(false);
    setTxModalOpen(true);
  };

  const handleDeleteTx = async (id: number) => {
    await db.transactions.delete(id);
  };

  const navItems: Array<{ id: Tab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'transactions', label: 'Ledger', icon: ListOrdered },
    { id: 'budgets', label: 'Plan', icon: Target },
    { id: 'insights', label: 'Insights', icon: PieChart },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const tabHeaderMeta: Record<Exclude<Tab, 'home'>, { title: string; subtitle: string }> = {
    transactions: { title: 'Ledger', subtitle: 'All income & expense history' },
    budgets: { title: 'Plan', subtitle: 'Budgets, savings goals & investments' },
    insights: { title: 'Insights', subtitle: 'Spending trends and financial reports' },
    settings: { title: 'Settings', subtitle: 'Preferences, categories & backup' },
  };

  const activeNavIndex = navItems.findIndex((item) => item.id === activeTab);

  // Back button hierarchy: modals/popovers/forms (20-40) -> Notifications (10) -> Home tab (5) -> exit app
  useBackHandler(onboarded && showNotifications, () => setShowNotifications(false), 10);
  useBackHandler(onboarded && !showNotifications && activeTab !== 'home', () => setActiveTab('home'), 5);

  const completeOnboarding = () => {
    localStorage.setItem('pockitry_onboarded_v1', 'true');
    setOnboarded(true);
    const reqPerm = (
      window as unknown as {
        Capacitor?: {
          Plugins?: { PockitryBars?: { requestNotificationPermission?: () => Promise<unknown> } };
        };
      }
    ).Capacitor?.Plugins?.PockitryBars?.requestNotificationPermission;
    if (reqPerm) {
      Promise.resolve(reqPerm()).catch(() => {});
    }
  };

  if (!onboarded) {
    return <OnboardingView onComplete={completeOnboarding} />;
  }

  return (
    <div className="min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] md:flex">
      {/* Desktop Sidebar (md and up) */}
      <aside className="hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col justify-between bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] p-5 sticky top-0 h-dvh">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-1">
            <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary)] text-white flex items-center justify-center shadow-sm">
              <Wallet className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight leading-tight">
                Pockitry
              </h1>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Track Smart. Spend Better.
              </p>
            </div>
          </div>

          {/* Primary Quick Add CTA */}
          <button
            type="button"
            onClick={() => openQuickAdd('expense')}
            className="w-full py-3 px-4 rounded-2xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display font-semibold text-sm shadow-sm flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.4} />
            Add Transaction
          </button>

          {/* Sidebar Navigation */}
          <nav aria-label="Desktop navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !showNotifications && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    setActiveTab(item.id);
                  }}
                  className={`w-full px-3.5 py-3 rounded-2xl flex items-center gap-3 text-sm transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-primary)]/12 dark:bg-[var(--brand-primary)]/18 text-[var(--brand-primary)] font-bold'
                      : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowNotifications(true)}
              className={`w-full px-3.5 py-3 rounded-2xl flex items-center justify-between text-sm transition-all cursor-pointer ${
                showNotifications
                  ? 'bg-[var(--brand-primary)]/12 dark:bg-[var(--brand-primary)]/18 text-[var(--brand-primary)] font-bold'
                  : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Bell className="w-5 h-5 shrink-0" strokeWidth={showNotifications ? 2.2 : 1.8} />
                <span>Notifications</span>
              </span>
              {unreadCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--status-expense)] text-white text-[12.5px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        <p className="text-[12.5px] text-[var(--text-muted)] px-2">
          Pockitry v{__APP_VERSION__} • On-Device
        </p>
      </aside>

      {/* Main App Container (Mobile full-bleed / Desktop full webview) */}
      <div className="relative flex-1 min-h-dvh flex flex-col bg-[var(--bg-canvas)]">
        {/* Top App Bar */}
        <header className="sticky top-0 z-20 px-4 md:px-8 pt-2 md:pt-4 pb-2 bg-[var(--bg-canvas)]/95 backdrop-blur-md flex items-center justify-between">
          <div className="w-full max-w-6xl mx-auto flex items-center justify-between">
            {activeTab === 'home' && !showNotifications ? (
              <>
                <div className="flex items-center gap-2.5 md:hidden">
                  <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary)] text-white flex items-center justify-center shadow-sm">
                    <Wallet className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div>
                    <h1 className="font-display text-lg font-bold tracking-tight leading-tight">
                      Pockitry
                    </h1>
                    <p className="text-[12.5px] text-[var(--text-secondary)]">
                      Track Smart. Spend Better.
                    </p>
                  </div>
                </div>
                <div className="hidden md:block">
                  <h2 className="font-display text-xl font-bold tracking-tight leading-tight">
                    Dashboard
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Your financial overview &amp; recent activity
                  </p>
                </div>
              </>
            ) : showNotifications ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  aria-label="Go back"
                  className="w-9 h-9 -ml-1.5 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" strokeWidth={2} />
                </button>
                <div>
                  <h1 className="font-display text-lg md:text-xl font-bold tracking-tight leading-tight">
                    Notifications
                  </h1>
                  <p className="text-[12.5px] md:text-xs text-[var(--text-secondary)]">
                    {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <h1 className="font-display text-lg md:text-xl font-bold tracking-tight leading-tight">
                  {tabHeaderMeta[activeTab === 'home' ? 'transactions' : activeTab].title}
                </h1>
                <p className="text-[12.5px] md:text-xs text-[var(--text-secondary)]">
                  {tabHeaderMeta[activeTab === 'home' ? 'transactions' : activeTab].subtitle}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowNotifications((prev) => !prev)}
              aria-label="Notifications and reminders"
              className={`relative w-10 h-10 flex items-center justify-center active:scale-90 transition cursor-pointer ${
                showNotifications
                  ? 'text-[var(--brand-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bell className="w-5 h-5" strokeWidth={1.9} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--status-expense)] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Main Screen Content */}
        <main className="flex-1 px-4 md:px-8 pt-2 md:pt-4 pb-24 md:pb-12 overflow-y-auto">
          <div className="w-full max-w-6xl mx-auto">
            {showNotifications ? (
              <div key="notifications" className="animate-screen-in">
                <NotificationsView
                  alerts={alerts}
                  unreadCount={unreadCount}
                  readSet={readSet}
                  onMarkRead={markAsRead}
                  onMarkAllRead={markAllAsRead}
                  onDismiss={dismissAlert}
                />
              </div>
            ) : (
              <div key={activeTab} className="animate-screen-in">
                {activeTab === 'home' && (
                  <DashboardView
                    monthKey={monthKey}
                    onChangeMonth={setMonthKey}
                    onQuickAdd={openQuickAdd}
                    onSelectTransaction={setDetailTx}
                    onViewAllTransactions={() => setActiveTab('transactions')}
                  />
                )}

                {activeTab === 'transactions' && (
                  <TransactionsView
                    onSelectTransaction={setDetailTx}
                    onQuickAdd={openQuickAdd}
                    typeFilter={ledgerTypeFilter}
                    onTypeFilterChange={setLedgerTypeFilter}
                  />
                )}

                {activeTab === 'budgets' && (
                  <BudgetsView
                    monthKey={monthKey}
                    onChangeMonth={setMonthKey}
                    subTab={planSubTab}
                    onSubTabChange={setPlanSubTab}
                    addTrigger={planAddTrigger}
                  />
                )}

                {activeTab === 'insights' && <InsightsView monthKey={monthKey} />}

                {activeTab === 'settings' && (
                  <SettingsView onOpenCategories={() => setCategoriesOpen(true)} />
                )}
              </div>
            )}
          </div>
        </main>

        {/* Floating Quick Add Action (Home, Ledger & Plan — always pinned above scrolling) */}
        {!showNotifications && (activeTab === 'home' || activeTab === 'transactions' || activeTab === 'budgets') && (
          <div className="fixed bottom-[66px] md:bottom-8 inset-x-0 md:left-auto md:right-8 px-4 flex justify-end pointer-events-none z-30">
            <button
              type="button"
              onClick={handleFloatingAdd}
              aria-label={
                activeTab === 'budgets'
                  ? planSubTab === 'budgets'
                    ? 'Add budget'
                    : planSubTab === 'goals'
                      ? 'Add savings goal'
                      : planSubTab === 'investments'
                        ? 'Add asset'
                        : 'Add loan'
                  : activeTab === 'transactions' && ledgerTypeFilter === 'income'
                    ? 'Add income'
                    : activeTab === 'transactions' && ledgerTypeFilter === 'expense'
                      ? 'Add expense'
                      : 'Add transaction'
              }
              className={`pointer-events-auto w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-[0_8px_20px_-4px_rgba(15,118,110,0.45)] active:scale-95 transition-all duration-200 cursor-pointer ${
                activeTab === 'transactions' && ledgerTypeFilter === 'expense'
                  ? 'bg-[var(--status-expense)]'
                  : activeTab === 'transactions' && ledgerTypeFilter === 'income'
                    ? 'bg-[var(--status-income)]'
                    : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]'
              }`}
            >
              <Plus className="w-6 h-6" strokeWidth={2.4} />
            </button>
          </div>
        )}

        {/* Mobile-only Standard Bottom Navigation Bar */}
        <nav
          aria-label="Primary navigation"
          className="md:hidden fixed -bottom-px inset-x-0 w-full z-20 bg-[var(--bg-canvas)] pb-px"
        >
          <div className="relative grid grid-cols-5 items-center h-[54px] px-1.5">
            {/* Sliding One-to-One Active Pill */}
            {!showNotifications && activeNavIndex >= 0 && (
              <div
                aria-hidden="true"
                className="absolute inset-y-1 left-1.5 right-1.5 pointer-events-none"
              >
                <div
                  className="h-full w-1/5 px-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translateX(${activeNavIndex * 100}%)` }}
                >
                  <div className="w-full h-full rounded-2xl bg-[var(--brand-primary)]/12 dark:bg-[var(--brand-primary)]/18" />
                </div>
              </div>
            )}

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !showNotifications && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    setActiveTab(item.id);
                  }}
                  className={`relative z-10 h-full flex flex-col items-center justify-center gap-1 text-[11.5px] transition-colors duration-150 active:opacity-75 cursor-pointer ${
                    active
                      ? 'text-[var(--brand-primary)] font-semibold'
                      : 'text-[var(--text-muted)] font-medium hover:text-[var(--text-secondary)]'
                  }`}
                >
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                  <span className="leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Modals */}
        <TransactionModal
          open={txModalOpen}
          onClose={() => setTxModalOpen(false)}
          initialType={txModalType}
          lockType={txModalLockType}
          editingTransaction={editingTx}
          onOpenCategories={() => {
            setTxModalOpen(false);
            setCategoriesOpen(true);
          }}
        />

        <TransactionDetailModal
          transaction={detailTx}
          category={detailTx ? categoryMap.get(detailTx.categoryId) : undefined}
          onClose={() => setDetailTx(null)}
          onEdit={openEditTx}
          onDelete={handleDeleteTx}
        />

        <CategoryManagerModal
          open={categoriesOpen}
          onClose={() => setCategoriesOpen(false)}
        />

        <BottomSheet
          open={pendingSyncPayload !== null}
          onClose={() => setPendingSyncPayload(null)}
          title="Replace Browser Data?"
          subtitle="This browser already has local Pockitry data"
        >
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Importing this sync link will replace your current browser data with{' '}
              <strong>{pendingSyncPayload?.transactions.length ?? 0}</strong> transactions,{' '}
              <strong>{pendingSyncPayload?.budgets.length ?? 0}</strong> budgets, and{' '}
              <strong>{pendingSyncPayload?.goals.length ?? 0}</strong> savings goals from your Pockitry app.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingSyncPayload(null)}
                className="flex-1 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] text-xs font-semibold cursor-pointer"
              >
                Keep Browser Data
              </button>
              <button
                type="button"
                onClick={confirmReplaceWithSync}
                className="flex-1 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
              >
                Replace &amp; Sync
              </button>
            </div>
          </div>
        </BottomSheet>

        {syncNotice && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] rounded-2xl px-4 py-3 bg-[var(--bg-surface)] border border-[var(--brand-primary)]/40 shadow-lg flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[var(--brand-primary)]">{syncNotice}</p>
            <button
              type="button"
              onClick={() => setSyncNotice('')}
              className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
