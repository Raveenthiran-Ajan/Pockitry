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
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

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

  const openQuickAdd = (type: 'expense' | 'income' = 'expense') => {
    setEditingTx(null);
    setTxModalType(type);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setTxModalOpen(true);
  };

  const handleDeleteTx = async (id: number) => {
    await db.transactions.delete(id);
  };

  const navItems: Array<{ id: Tab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'transactions', label: 'Ledger', icon: ListOrdered },
    { id: 'budgets', label: 'Budgets', icon: Target },
    { id: 'insights', label: 'Insights', icon: PieChart },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const tabHeaderMeta: Record<Exclude<Tab, 'home'>, { title: string; subtitle: string }> = {
    transactions: { title: 'Ledger', subtitle: 'All income & expense history' },
    budgets: { title: 'Budgets & Goals', subtitle: 'Monthly limits and savings targets' },
    insights: { title: 'Insights', subtitle: 'Spending trends and financial reports' },
    settings: { title: 'Settings', subtitle: 'Preferences, categories & backup' },
  };

  const activeNavIndex = navItems.findIndex((item) => item.id === activeTab);

  const completeOnboarding = () => {
    localStorage.setItem('pockitry_onboarded_v1', 'true');
    setOnboarded(true);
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
              <p className="text-[11px] text-[var(--text-secondary)]">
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
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--status-expense)] text-white text-[11px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        <p className="text-[11px] text-[var(--text-muted)] px-2">
          Pockitry v1.0.0 • On-Device
        </p>
      </aside>

      {/* Main App Container (Mobile full-bleed / Desktop full webview) */}
      <div className="relative flex-1 min-h-dvh flex flex-col bg-[var(--bg-canvas)]">
        {/* Top App Bar */}
        <header className="sticky top-0 z-20 px-4 md:px-8 pt-[max(0.75rem,calc(0.15rem+var(--safe-area-inset-top,env(safe-area-inset-top,0px))))] md:pt-4 pb-2.5 bg-[var(--bg-canvas)]/90 backdrop-blur-md flex items-center justify-between">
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
                    <p className="text-[11px] text-[var(--text-secondary)]">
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
                  <p className="text-[11px] md:text-xs text-[var(--text-secondary)]">
                    {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <h1 className="font-display text-lg md:text-xl font-bold tracking-tight leading-tight">
                  {tabHeaderMeta[activeTab === 'home' ? 'transactions' : activeTab].title}
                </h1>
                <p className="text-[11px] md:text-xs text-[var(--text-secondary)]">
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
        <main className="flex-1 px-4 md:px-8 pt-2 md:pt-4 pb-[calc(9.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] md:pb-12 overflow-y-auto">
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
                  />
                )}

                {activeTab === 'budgets' && (
                  <BudgetsView monthKey={monthKey} onChangeMonth={setMonthKey} />
                )}

                {activeTab === 'insights' && <InsightsView monthKey={monthKey} />}

                {activeTab === 'settings' && (
                  <SettingsView onOpenCategories={() => setCategoriesOpen(true)} />
                )}
              </div>
            )}
          </div>
        </main>

        {/* Mobile-only Floating Quick Add Action */}
        {!showNotifications && activeTab !== 'settings' && (
          <div className="md:hidden fixed bottom-[calc(80px+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] left-1/2 -translate-x-1/2 w-full px-4 flex justify-end pointer-events-none z-20">
            <button
              type="button"
              onClick={() => openQuickAdd('expense')}
              aria-label="Add transaction"
              className="pointer-events-auto w-13 h-13 rounded-2xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white flex items-center justify-center shadow-[0_10px_25px_-5px_rgba(15,118,110,0.45)] active:scale-90 transition-transform duration-150 cursor-pointer"
            >
              <Plus className="w-6 h-6" strokeWidth={2.4} />
            </button>
          </div>
        )}

        {/* Mobile-only Bottom Blur & Fade Backdrop Behind Floating Menu */}
        <div
          aria-hidden="true"
          className="md:hidden fixed bottom-0 inset-x-0 h-[calc(5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] z-10 pointer-events-none bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/75 to-transparent backdrop-blur-[3px]"
          style={{
            maskImage: 'linear-gradient(to top, black 55%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to top, black 55%, transparent 100%)',
          }}
        />

        {/* Mobile-only Full-Width Top-Curved Bottom Navigation (sits exactly on top of the phone's own nav bar) */}
        <nav
          aria-label="Primary navigation"
          className="md:hidden fixed bottom-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px))] inset-x-0 w-full z-20 bg-[var(--bg-surface)] rounded-t-[28px] rounded-b-none px-2 pt-2 pb-2 shadow-[0_-8px_30px_-6px_rgba(15,23,42,0.16)] border-t border-[var(--border-subtle)]/70"
        >
          <div className="relative grid grid-cols-5 items-center">
            {/* Sliding Active Pill */}
            {!showNotifications && activeNavIndex >= 0 && (
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/5 px-1 pointer-events-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `translateX(${activeNavIndex * 100}%)` }}
              >
                <div className="w-full h-full rounded-2xl bg-[var(--brand-primary)]/12 dark:bg-[var(--brand-primary)]/18" />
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
                  className={`relative z-10 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] transition-all duration-200 active:scale-90 cursor-pointer ${
                    active
                      ? 'text-[var(--brand-primary)] font-bold'
                      : 'text-[var(--text-muted)] font-medium hover:text-[var(--text-secondary)]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      active ? '-translate-y-0.5 scale-110' : 'translate-y-0 scale-100'
                    }`}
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
      </div>
    </div>
  );
}

export default App;
