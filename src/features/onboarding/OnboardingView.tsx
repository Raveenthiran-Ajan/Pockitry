import { ArrowRight, Monitor, Moon, Sun, Wallet } from 'lucide-react';
import { useSettings, type ThemeMode } from '../../hooks/useSettings';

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

  return (
    <div className="min-h-svh w-full flex justify-center items-center bg-[var(--bg-canvas)] text-[var(--text-primary)] md:p-6">
      <div className="w-full max-w-[430px] min-h-svh md:min-h-0 md:rounded-3xl md:border md:border-[var(--border-subtle)] md:shadow-2xl flex flex-col justify-between px-6 pt-8 pb-8 bg-[var(--bg-canvas)]">
        {/* Welcome Header */}
        <div className="space-y-4 text-center pt-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--brand-primary)] text-white flex items-center justify-center shadow-lg">
            <Wallet className="w-8 h-8" strokeWidth={2} />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Welcome to Pockitry
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Track Smart. Spend Better.
            </p>
            <div className="pt-1">
              <span className="inline-block px-3 py-1 rounded-full bg-[var(--brand-primary)]/10 text-[var(--brand-primary)] text-[12.5px] font-semibold">
                100% Free • No Login • On-Device
              </span>
            </div>
          </div>
        </div>

        {/* Quick Appearance Setup (3 standalone choose buttons) */}
        <div className="my-6 space-y-3">
          <p className="text-center text-xs font-semibold text-[var(--text-secondary)]">
            Choose Appearance
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ theme: opt.id })}
                  className={`py-3.5 px-2 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition active:scale-[0.97] cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-primary)]/12 border-[var(--brand-primary)] text-[var(--brand-primary)] shadow-xs'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={active ? 2.2 : 1.9} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-center text-[12.5px] text-[var(--text-muted)]">
            You can change theme or currency anytime in Settings.
          </p>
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
