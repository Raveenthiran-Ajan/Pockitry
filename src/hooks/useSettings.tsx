import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { setCurrencyDisplayOptions } from '../utils/formatters';

export type CurrencyCode =
  | 'LKR' | 'USD' | 'EUR' | 'GBP' | 'INR' | 'AUD' | 'CAD' | 'JPY' | 'SGD'
  | 'AED' | 'SAR' | 'CNY' | 'CHF' | 'MYR' | 'THB' | 'PKR' | 'BDT' | 'NPR'
  | 'KRW' | 'NZD' | 'ZAR' | 'BRL' | 'RUB' | 'TRY' | 'IDR' | 'PHP' | 'VND';

export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'MMM D, YYYY';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface NotificationPrefs {
  budgetWarnings: boolean;
  budgetExceeded: boolean;
  goalReminders: boolean;
  loanReminders: boolean;
  monthlySummary: boolean;
}

export interface AppSettings {
  currency: CurrencyCode;
  showCurrencySymbol: boolean;
  theme: ThemeMode;
  dateFormat: DateFormatOption;
  budgetWarningPercent: number;
  syncInvestmentsWithBalance: boolean;
  notifications: NotificationPrefs;
}

const DEFAULT_SETTINGS: AppSettings = {
  currency: 'LKR',
  showCurrencySymbol: true,
  theme: 'system',
  dateFormat: 'DD/MM/YYYY',
  budgetWarningPercent: 80,
  syncInvestmentsWithBalance: true,
  notifications: {
    budgetWarnings: true,
    budgetExceeded: true,
    goalReminders: true,
    loanReminders: true,
    monthlySummary: true,
  },
};

const STORAGE_KEY = 'pockitry_settings_v1';

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  updateNotifications: (partial: Partial<NotificationPrefs>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);
let lastAppliedDark: boolean | null = null;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        notifications: {
          ...DEFAULT_SETTINGS.notifications,
          ...(parsed.notifications ?? {}),
        },
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    setCurrencyDisplayOptions({ showSymbol: settings.showCurrencySymbol });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const capPlugins = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            PockitryBars?: {
              setDarkBars?: (opts: { isDark: boolean }) => void;
              getSystemDark?: () => Promise<{ isDark: boolean }>;
              addListener?: (
                eventName: string,
                cb: (data: { isDark: boolean }) => void
              ) => Promise<{ remove: () => void }>;
            };
          };
        };
      }
    ).Capacitor?.Plugins;

    const applyResolvedDark = (resolvedDark: boolean) => {
      if (lastAppliedDark === resolvedDark) {
        return;
      }
      lastAppliedDark = resolvedDark;

      if (resolvedDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }

      const barColor = resolvedDark ? '#090D16' : '#F6F8F7';
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', barColor);
      }

      capPlugins?.PockitryBars?.setDarkBars?.({ isDark: resolvedDark });
    };

    const syncTheme = () => {
      if (settings.theme === 'dark') {
        applyResolvedDark(true);
        return;
      }
      if (settings.theme === 'light') {
        applyResolvedDark(false);
        return;
      }
      // System mode: check native Android uiMode if running inside Capacitor, otherwise browser media query
      try {
        const maybeSysDark = capPlugins?.PockitryBars?.getSystemDark?.();
        if (maybeSysDark && typeof (maybeSysDark as Promise<unknown>).then === 'function') {
          (maybeSysDark as Promise<{ isDark: boolean }>)
            .then((res) => applyResolvedDark(Boolean(res?.isDark)))
            .catch(() => applyResolvedDark(media.matches));
          return;
        }
      } catch {
        // Fallback to browser media query
      }
      applyResolvedDark(media.matches);
    };

    syncTheme();

    if (settings.theme === 'system') {
      const onMediaChange = () => syncTheme();
      media.addEventListener('change', onMediaChange);
      let listenerHandle: { remove?: () => void } | null = null;
      try {
        const maybeListener = capPlugins?.PockitryBars?.addListener?.(
          'systemThemeChanged',
          (data) => {
            applyResolvedDark(Boolean(data?.isDark));
          }
        );
        if (maybeListener && typeof (maybeListener as Promise<unknown>).then === 'function') {
          (maybeListener as Promise<{ remove?: () => void }>)
            .then((handle) => {
              listenerHandle = handle ?? null;
            })
            .catch(() => {});
        }
      } catch {
        // Ignore if plugin listener API is unavailable
      }

      return () => {
        media.removeEventListener('change', onMediaChange);
        try {
          listenerHandle?.remove?.();
        } catch {
          // Ignore cleanup errors
        }
      };
    }
  }, [settings.theme]);

  const updateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  };

  const updateNotifications = (partial: Partial<NotificationPrefs>) => {
    setSettings((prev) => ({
      ...prev,
      notifications: { ...prev.notifications, ...partial },
    }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings, updateNotifications, resetSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
