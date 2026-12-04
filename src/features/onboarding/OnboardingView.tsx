import { ArrowRight, Monitor, Moon, Sun, Wallet } from 'lucide-react';
import { useSettings, type CurrencyCode, type ThemeMode } from '../../hooks/useSettings';
import { CURRENCIES } from '../../utils/formatters';
import { PremiumSelect } from '../../components/ui/PremiumSelect';

interface OnboardingViewProps {
  onComplete: () => void;
}

export function OnboardingView({ onComplete }: OnboardingViewProps) {
  const { settings, updateSettings } = useSettings();

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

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

  return (
    <div className="min-h-dvh w-full flex justify-center items-center bg-[var(--bg-canvas)] text-[var(--text-primary)] md:p-6">
      <div className="w-full max-w-[430px] min-h-dvh md:min-h-0 md:rounded-3xl md:border md:border-[var(--border-subtle)] md:shadow-2xl flex flex-col justify-between px-6 pt-10 pb-[max(2rem,env(safe-area-inset-bottom))] bg-[var(--bg-canvas)] animate-screen-in">
        {/* Welcome Header */}
        <div className="space-y-4 text-center pt-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--brand-primary)] text-white flex items-center justify-center shadow-lg">
            <Wallet className="w-8 h-8" strokeWidth={2} />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Welcome to Pockitry
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Track Smart. Spend Better.
            </p>
          </div>
        </div>

        {/* Quick Setup Card (Mode + Currency) */}
        <div className="my-8 rounded-3xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5 shadow-xs">
          {/* Appearance Mode */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Appearance Mode
            </label>
            <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ theme: opt.id })}
                    className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--brand-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Default Currency */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Default Currency
            </label>
            <PremiumSelect<CurrencyCode>
              searchable
              searchPlaceholder="Search by country or currency (e.g. Sri Lanka, INR, USD)"
              label="Select Default Currency"
              value={settings.currency}
              options={currencyOptions}
              onChange={(val) => updateSettings({ currency: val })}
            />
          </div>
        </div>

        {/* Get Started */}
        <button
          type="button"
          onClick={onComplete}
          className="w-full py-4 rounded-2xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display font-bold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
        >
          <span>Get Started</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
