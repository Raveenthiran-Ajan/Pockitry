import { useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  Monitor,
  Moon,
  Sun,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useSettings,
  type CurrencyCode,
  type DateFormatOption,
  type ThemeMode,
} from '../../hooks/useSettings';
import { CURRENCIES } from '../../utils/formatters';
import {
  buildBrowserSyncUrl,
  clearAllLocalData,
  exportBackupJSON,
  importBackupJSON,
} from '../../db/backup';
import { PremiumSelect } from '../../components/ui/PremiumSelect';
import { PremiumSwitch } from '../../components/ui/PremiumSwitch';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { useBackHandler } from '../../hooks/useBackHandler';

interface SettingsViewProps {
  onOpenCategories: () => void;
}

const WEB_URL_STORAGE_KEY = 'pockitry_web_url_v1';

function getDefaultWebAppUrl(): string {
  try {
    const saved = localStorage.getItem(WEB_URL_STORAGE_KEY);
    if (saved) return saved;
  } catch {
    // Ignore storage errors
  }
  const envUrl = (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim();
  if (envUrl) return envUrl;
  if (
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return '';
}

export function SettingsView({ onOpenCategories }: SettingsViewProps) {
  const { settings, updateSettings, updateNotifications, resetSettings } = useSettings();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusType, setStatusType] = useState<'success' | 'error' | 'info'>('info');
  const [backupState, setBackupState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [restoreState, setRestoreState] = useState<'idle' | 'uploading' | 'restored'>('idle');
  const [restoreProgress, setRestoreProgress] = useState(0);
  const [notifStatus, setNotifStatus] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [webAppUrl, setWebAppUrl] = useState<string>(getDefaultWebAppUrl);
  const [syncingBrowser, setSyncingBrowser] = useState(false);
  const [copiedSyncLink, setCopiedSyncLink] = useState(false);

  useBackHandler(confirmClear, () => setConfirmClear(false), 15);

  const handleBackup = async () => {
    setBackupState('saving');
    setRestoreState('idle');
    setStatusMsg('');
    try {
      const filename = await exportBackupJSON();
      setBackupState('saved');
      setStatusType('success');
      setStatusMsg(`Backup completed! Saved as ${filename}`);
      setTimeout(() => setBackupState('idle'), 4500);
    } catch {
      setBackupState('idle');
      setStatusType('error');
      setStatusMsg('Could not save backup file.');
    }
  };

  const handleRestore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreState('uploading');
    setBackupState('idle');
    setRestoreProgress(20);
    setStatusMsg('');

    const progressTimer = window.setInterval(() => {
      setRestoreProgress((prev) => (prev >= 88 ? prev : prev + 14));
    }, 140);

    try {
      // Brief minimum animation so users clearly see the upload/restore progress
      const [res] = await Promise.all([
        importBackupJSON(file),
        new Promise((resolve) => setTimeout(resolve, 650)),
      ]);
      window.clearInterval(progressTimer);
      setRestoreProgress(100);
      setRestoreState('restored');
      setStatusType('success');
      const invPart = res.investmentCount > 0 ? ` and ${res.investmentCount} investments` : '';
      setStatusMsg(`Restore successful! Loaded ${res.count} transactions${invPart}.`);
      setTimeout(() => {
        setRestoreState('idle');
        setRestoreProgress(0);
      }, 4500);
    } catch {
      window.clearInterval(progressTimer);
      setRestoreProgress(0);
      setRestoreState('idle');
      setStatusType('error');
      setStatusMsg('Could not restore file. Please select a valid Pockitry backup.');
    }
    e.target.value = '';
  };

  const handleClearAll = async () => {
    await clearAllLocalData();
    resetSettings();
    setConfirmClear(false);
    setStatusType('info');
    setStatusMsg('All local data has been cleared.');
  };

  const handleTestOutsideNotification = async () => {
    const title = 'Pockitry Alert';
    const message = 'Outside-app notifications are enabled! You will get budget, goal, and summary reminders.';

    const plugin = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            PockitryBars?: {
              requestNotificationPermission?: () => Promise<{ granted: boolean }>;
              showNotification?: (opts: {
                id: string;
                title: string;
                message: string;
                level: string;
              }) => Promise<{ shown: boolean }>;
              scheduleDailyCheck?: () => Promise<{ scheduled: boolean }>;
            };
          };
        };
      }
    ).Capacitor?.Plugins?.PockitryBars;

    if (plugin?.showNotification) {
      try {
        if (plugin.requestNotificationPermission) {
          await plugin.requestNotificationPermission();
        }
        const res = await plugin.showNotification({
          id: `test-${Date.now()}`,
          title,
          message,
          level: 'info',
        });
        if (plugin.scheduleDailyCheck) {
          await plugin.scheduleDailyCheck().catch(() => {});
        }
        setNotifStatus(
          res.shown
            ? 'Test notification sent! Check your phone notification shade.'
            : 'Please allow notification permission for Pockitry in Android Settings.',
        );
      } catch {
        setNotifStatus('Could not send system notification. Check app notification settings.');
      }
      return;
    }

    if (typeof Notification === 'undefined') {
      setNotifStatus('This browser does not support system notifications.');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }

    if (perm !== 'granted') {
      setNotifStatus('Notifications are blocked. Allow them in your browser site settings.');
      return;
    }

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, {
          body: message,
          icon: '/icons/icon-192.webp',
          badge: '/icons/icon-192.webp',
          tag: 'pockitry-test',
        });
      } else {
        new Notification(title, { body: message, tag: 'pockitry-test' });
      }
      setNotifStatus('Test notification sent to your device!');
    } catch {
      setNotifStatus('Could not display browser notification.');
    }
  };

  const handleWebUrlChange = (value: string) => {
    setWebAppUrl(value);
    try {
      localStorage.setItem(WEB_URL_STORAGE_KEY, value.trim());
    } catch {
      // Ignore storage errors
    }
  };

  const handleOpenInBrowser = async () => {
    setSyncingBrowser(true);
    try {
      const syncUrl = await buildBrowserSyncUrl(webAppUrl);
      window.open(syncUrl, '_blank', 'noopener,noreferrer');
      setStatusMsg('Opened browser with your encrypted-local #sync link.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not build browser sync link.');
    } finally {
      setSyncingBrowser(false);
    }
  };

  const handleCopySyncLink = async () => {
    setSyncingBrowser(true);
    try {
      const syncUrl = await buildBrowserSyncUrl(webAppUrl);
      await navigator.clipboard.writeText(syncUrl);
      setCopiedSyncLink(true);
      setStatusMsg('Sync link copied! Paste it into your phone browser.');
      setTimeout(() => setCopiedSyncLink(false), 2500);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not copy sync link.');
    } finally {
      setSyncingBrowser(false);
    }
  };

  const currencyOptions = Object.values(CURRENCIES).map((c) => ({
    value: c.code,
    label: `${c.code} (${c.name})`,
    description: `Symbol: ${c.symbol}`,
    icon: (
      <span className="w-8 h-8 rounded-lg bg-[var(--brand-soft)]/50 text-[var(--brand-primary)] font-display text-xs font-bold flex items-center justify-center">
        {c.symbol}
      </span>
    ),
  }));

  const dateFormatOptions: Array<{ value: DateFormatOption; label: string; description: string }> = [
    { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY', description: 'e.g., 04/12/2026' },
    { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY', description: 'e.g., 12/04/2026' },
    { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD', description: 'e.g., 2026-12-04' },
    { value: 'MMM D, YYYY', label: 'MMM D, YYYY', description: 'e.g., Dec 4, 2026' },
  ];

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div
          className={`rounded-2xl p-3.5 text-xs font-semibold flex items-center gap-2 border ${
            statusType === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
              : statusType === 'error'
                ? 'bg-[var(--status-expense)]/10 border-[var(--status-expense)]/30 text-[var(--status-expense)]'
                : 'bg-[var(--brand-soft)]/50 border-[var(--brand-primary)]/30 text-[var(--brand-primary)]'
          }`}
        >
          {statusType === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          {/* General Preferences */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
          Preferences
        </h2>

        <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Default Currency
            </label>
            <PremiumSelect<CurrencyCode>
              searchable
              searchPlaceholder="Search by country or currency (e.g. Sri Lanka, INR, Dollar)"
              label="Select Default Currency"
              value={settings.currency}
              options={currencyOptions}
              onChange={(val) => updateSettings({ currency: val })}
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <p className="text-sm font-semibold">Show Currency Symbol</p>
            <PremiumSwitch
              label="Show currency symbol"
              checked={settings.showCurrencySymbol}
              onChange={(checked) => updateSettings({ showCurrencySymbol: checked })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Date Format
            </label>
            <PremiumSelect<DateFormatOption>
              label="Select Date Format"
              value={settings.dateFormat}
              options={dateFormatOptions}
              onChange={(val) => updateSettings({ dateFormat: val })}
            />
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Appearance
            </p>
            <div className="relative grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
              <div
                aria-hidden="true"
                className="absolute inset-y-1 left-1 right-1 pointer-events-none"
              >
                <div
                  className="h-full w-1/3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `translateX(${
                      (['light', 'dark', 'system'].indexOf(settings.theme)) * 100
                    }%)`,
                  }}
                >
                  <div className="w-full h-full rounded-xl bg-[var(--bg-surface)] shadow-xs" />
                </div>
              </div>
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as Array<{ id: ThemeMode; label: string; icon: typeof Sun }>
              ).map((item) => {
                const Icon = item.icon;
                const active = settings.theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateSettings({ theme: item.id })}
                    className={`relative z-10 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer ${
                      active
                        ? 'text-[var(--brand-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Budget & Categories */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
          Budgets &amp; Categories
        </h2>

        <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Budget Warning Threshold</span>
              <span className="font-display font-bold tabular-nums text-[var(--brand-primary)]">
                {settings.budgetWarningPercent}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={settings.budgetWarningPercent}
              onChange={(e) => updateSettings({ budgetWarningPercent: Number(e.target.value) })}
              className="w-full accent-[var(--brand-primary)] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onOpenCategories}
            className="w-full pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-sm font-semibold cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--brand-primary)]">
                <Tag className="w-4 h-4" />
              </span>
              Manage Categories
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
          </button>
        </div>
      </section>
        </div>

        <div className="space-y-5">
      {/* Notifications */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1 flex items-center gap-1.5">
          <Bell className="w-3.5 h-3.5" /> Notifications &amp; Reminders
        </h2>

        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          {[
            { key: 'budgetWarnings', label: 'Budget limit warnings' },
            { key: 'budgetExceeded', label: 'Budget exceeded alerts' },
            { key: 'goalReminders', label: 'Savings goal reminders' },
            { key: 'monthlySummary', label: 'Monthly financial summary' },
          ].map((item) => {
            const k = item.key as keyof typeof settings.notifications;
            return (
              <div key={item.key} className="flex items-center justify-between p-3.5">
                <span className="text-sm font-medium">{item.label}</span>
                <PremiumSwitch
                  label={item.label}
                  checked={settings.notifications[k]}
                  onChange={(next) => updateNotifications({ [k]: next })}
                />
              </div>
            );
          })}
          <div className="p-3.5 space-y-2">
            <button
              type="button"
              onClick={handleTestOutsideNotification}
              className="w-full py-2.5 px-3 rounded-xl bg-[var(--bg-surface-muted)] hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-2 text-[var(--brand-primary)] cursor-pointer transition"
            >
              <BellRing className="w-4 h-4" />
              Enable &amp; Test Outside-App Alert
            </button>
            {notifStatus && (
              <p className="text-[11.5px] font-medium text-[var(--text-secondary)] text-center">
                {notifStatus}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Backup & Data */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
          Backup &amp; Data
        </h2>

        <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={backupState === 'saving' || restoreState === 'uploading'}
              onClick={handleBackup}
              className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-70 cursor-pointer active:scale-[0.98] ${
                backupState === 'saved'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : backupState === 'saving'
                    ? 'bg-[var(--brand-primary)] text-white'
                    : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-90'
              }`}
            >
              {backupState === 'saving' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : backupState === 'saved' ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Backed Up!
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-[var(--brand-primary)]" />
                  Backup Data
                </>
              )}
            </button>
            <button
              type="button"
              disabled={restoreState === 'uploading' || backupState === 'saving'}
              onClick={() => fileInputRef.current?.click()}
              className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-70 cursor-pointer active:scale-[0.98] ${
                restoreState === 'restored'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : restoreState === 'uploading'
                    ? 'bg-[var(--brand-primary)] text-white'
                    : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-90'
              }`}
            >
              {restoreState === 'uploading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Restoring...
                </>
              ) : restoreState === 'restored' ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Restored!
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-[var(--brand-primary)]" />
                  Restore Data
                </>
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain,*/*"
              onChange={handleRestore}
              className="hidden"
            />
          </div>

          {restoreState === 'uploading' && (
            <div className="rounded-xl p-3 bg-[var(--bg-surface-muted)] space-y-2">
              <div className="flex items-center justify-between text-[11.5px] font-semibold">
                <span className="flex items-center gap-1.5 text-[var(--brand-primary)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Uploading &amp; restoring backup...
                </span>
                <span className="tabular-nums text-[var(--text-secondary)]">{restoreProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)] transition-all duration-150"
                  style={{ width: `${restoreProgress}%` }}
                />
              </div>
            </div>
          )}

          {statusMsg && (
            <p
              className={`text-xs font-semibold px-0.5 flex items-center gap-1.5 ${
                statusType === 'success'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : statusType === 'error'
                    ? 'text-[var(--status-expense)]'
                    : 'text-[var(--brand-primary)]'
              }`}
            >
              {statusType === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{statusMsg}</span>
            </p>
          )}

          {/* Continue in Browser (On-Device URL #sync) */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Globe className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
              <span>Continue in Browser (Same Phone)</span>
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
              Transfers your exact data to your phone&apos;s browser using the URL <code className="font-mono">#hash</code>—stays 100% on this phone and is never sent to any server.
            </p>
            <input
              type="url"
              value={webAppUrl}
              onChange={(e) => handleWebUrlChange(e.target.value)}
              placeholder="https://your-domain.com/app/"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={syncingBrowser || !webAppUrl.trim()}
                onClick={handleOpenInBrowser}
                className="p-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in Browser
              </button>
              <button
                type="button"
                disabled={syncingBrowser || !webAppUrl.trim()}
                onClick={handleCopySyncLink}
                className="p-2.5 rounded-xl bg-[var(--bg-surface-muted)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {copiedSyncLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                    Copy Sync Link
                  </>
                )}
              </button>
            </div>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="w-full p-3 rounded-xl bg-[var(--status-expense)]/10 text-[var(--status-expense)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Clear All Data
            </button>
          ) : (
            <div className="p-3 rounded-xl border border-[var(--status-expense)] bg-[var(--status-expense)]/5 space-y-2">
              <p className="text-xs font-semibold text-[var(--status-expense)]">
                Delete all transactions, budgets, goals, and custom categories?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 py-2 rounded-lg bg-[var(--bg-surface)] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="flex-1 py-2 rounded-lg bg-[var(--status-expense)] text-white text-xs font-semibold cursor-pointer"
                >
                  Yes, Delete Everything
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* App Guide & Help */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
          Help &amp; Guide
        </h2>

        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="w-full p-3.5 flex items-center justify-between text-sm font-semibold cursor-pointer hover:bg-[var(--bg-surface-muted)]/40 transition"
          >
            <span className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--brand-primary)]">
                <BookOpen className="w-4 h-4" />
              </span>
              User Guide &amp; FAQs
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
          </button>
        </div>
      </section>

      {/* About */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
          About
        </h2>
        <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center gap-2 font-display text-sm font-bold">
            <Info className="w-4 h-4 text-[var(--brand-primary)]" />
            Pockitry v{__APP_VERSION__}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Track Smart. Spend Better.
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)] leading-relaxed pt-0.5">
            A modern, 100% free personal finance &amp; budget tracker stored privately on your device.
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)] pt-1">
            &copy; 2026 Pockitry. All rights reserved.
          </p>
        </div>
      </section>
        </div>
      </div>

      {/* User Guide & FAQs Sheet */}
      <BottomSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Pockitry Guide & FAQs"
        subtitle="Everything you need to know"
      >
        <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)] space-y-1">
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              1. Quick Expense &amp; Income Entry
            </p>
            <p>
              Tap the floating <strong>+</strong> button on any screen (or use Quick Actions on Home) to log an expense or income in seconds. You can customize categories, icons, and colors anytime.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)] space-y-1">
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              2. Budgets, Goals &amp; Investments
            </p>
            <p>
              Open the <strong>Plan</strong> tab to set monthly budgets, track savings goals, and log share buy/sell investments with automatic profit and return % calculations.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)] space-y-1">
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              3. Auditor PDF &amp; CSV Reports
            </p>
            <p>
              In the <strong>Insights</strong> tab, choose Daily, Weekly, Monthly, Yearly, or a Custom date range, then tap <strong>Export PDF</strong> or <strong>Export CSV</strong> to download a formatted financial statement.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)] space-y-1">
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              4. 100% On-Device Privacy &amp; Backups
            </p>
            <p>
              Pockitry has no login and no cloud servers. All data stays on your device. Use <strong>Backup Data</strong> in Settings regularly to save a copy before switching phones.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[var(--bg-surface-muted)] space-y-1">
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              5. How to Add to Home Screen (iOS &amp; Android)
            </p>
            <p>
              <strong>iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> icon at the bottom, scroll down, and tap <strong>Add to Home Screen</strong>.<br />
              <strong>Android (Chrome):</strong> Tap the <strong>⋮ Menu</strong> icon at the top right and choose <strong>Add to Home screen</strong> or <strong>Install app</strong>. It runs full-screen offline like a native app.
            </p>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
