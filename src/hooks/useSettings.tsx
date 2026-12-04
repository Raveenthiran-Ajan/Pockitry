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
  monthlySummary: boolean;
}

export interface AppSettings {
  currency: CurrencyCode;
  showCurrencySymbol: boolean;
  theme: ThemeMode;
  dateFormat: DateFormatOption;
  budgetWarningPercent: number;
  notifications: NotificationPrefs;
}

const DEFAULT_SETTINGS: AppSettings = {
  currency: 'LKR',
  showCurrencySymbol: true,
  theme: 'system',
  dateFormat: 'DD/MM/YYYY',
  budgetWarningPercent: 80,
  notifications: {
    budgetWarnings: true,
    budgetExceeded: true,
    goalReminders: true,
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

    const applyTheme = () => {
      const resolvedDark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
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

      const capPlugins = (
        window as unknown as {
          Capacitor?: {
            Plugins?: {
              PockitryBars?: { setDarkBars?: (opts: { isDark: boolean }) => void };
              SystemBars?: { setStyle?: (opts: { style: 'DARK' | 'LIGHT' }) => void };
            };
          };
        }
      ).Capacitor?.Plugins;

      const syncNativeBars = () => {
        capPlugins?.SystemBars?.setStyle?.({ style: resolvedDark ? 'DARK' : 'LIGHT' });
        capPlugins?.PockitryBars?.setDarkBars?.({ isDark: resolvedDark });
      };

      syncNativeBars();
      setTimeout(syncNativeBars, 150);
      setTimeout(syncNativeBars, 500);
    };

    applyTheme();
    if (settings.theme === 'system') {
      media.addEventListener('change', applyTheme);
      return () => media.removeEventListener('change', applyTheme);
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
