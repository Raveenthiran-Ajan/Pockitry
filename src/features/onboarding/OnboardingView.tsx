import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Monitor,
  Moon,
  Sun,
  Wallet,
} from 'lucide-react';
import { useSettings, type ThemeMode } from '../../hooks/useSettings';

interface OnboardingViewProps {
  onComplete: () => void;
}

export function OnboardingView({ onComplete }: OnboardingViewProps) {
  const { settings, updateSettings } = useSettings();
  const [step, setStep] = useState(0);

  const themeOptions: Array<{
    id: ThemeMode;
    label: string;
    desc: string;
    icon: typeof Sun;
  }> = [
    { id: 'light', label: 'Light Mode', desc: 'Crisp alabaster & emerald', icon: Sun },
    { id: 'dark', label: 'Dark Mode', desc: 'Obsidian slate for night', icon: Moon },
    { id: 'system', label: 'System Default', desc: 'Matches your device theme', icon: Monitor },
  ];

  const handleNext = () => {
    if (step < 2) {
      setStep((s) => s + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div className="min-h-dvh w-full flex justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="w-full max-w-[430px] min-h-dvh flex flex-col justify-between px-6 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] bg-[var(--bg-canvas)] sm:border-x sm:border-[var(--border-subtle)] sm:shadow-xl">
        {/* Top Skip Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[var(--brand-primary)] text-white flex items-center justify-center shadow-sm">
              <Wallet className="w-4 h-4" strokeWidth={2} />
            </div>
            <span className="font-display text-base font-bold">Pockitry</span>
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition cursor-pointer"
          >
            Skip
          </button>
        </div>

        {/* Slide Content */}
        <div key={step} className="animate-screen-in my-auto py-8 space-y-6">
          {step === 0 && (
            <div className="text-center space-y-5">
              <div className="w-56 h-56 mx-auto rounded-3xl overflow-hidden shadow-lg border border-[var(--border-subtle)] bg-[#F6F8F7]">
                <img
                  src="./onboarding/slide1.webp"
                  alt="Private on-device wallet"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-extrabold tracking-tight">
                  Track Smart. Spend Better.
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-[300px] mx-auto">
                  A calm, modern personal finance tracker. Zero login, zero cloud — all your financial data stays privately on your phone.
                </p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="text-center space-y-5">
              <div className="w-56 h-56 mx-auto rounded-3xl overflow-hidden shadow-lg border border-[var(--border-subtle)] bg-[#F6F8F7]">
                <img
                  src="./onboarding/slide2.webp"
                  alt="Budgets, savings goals, and insights"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-extrabold tracking-tight">
                  Budgets, Goals &amp; Reports
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-[300px] mx-auto">
                  Set monthly category limits, track savings milestones, get instant alerts, and export auditor-ready PDF &amp; CSV reports anytime.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="text-center space-y-1.5">
                <h1 className="font-display text-2xl font-extrabold tracking-tight">
                  Choose Your Style
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  Pick Light, Dark, or follow your device system theme.
                </p>
              </div>

              <div className="space-y-2.5">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = settings.theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSettings({ theme: opt.id })}
                      className={`w-full p-4 rounded-2xl border flex items-center justify-between transition text-left cursor-pointer ${
                        active
                          ? 'bg-[var(--brand-primary)]/10 border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            active
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold">{opt.label}</p>
                          <p className="text-xs text-[var(--text-muted)]">{opt.desc}</p>
                        </div>
                      </div>

                      {active && (
                        <span className="w-6 h-6 rounded-full bg-[var(--brand-primary)] text-white flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Dots & CTA */}
        <div className="space-y-5">
          <div className="flex items-center justify-center gap-2">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setStep(idx)}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  step === idx
                    ? 'w-7 bg-[var(--brand-primary)]'
                    : 'w-2 bg-[var(--border-subtle)]'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="w-full py-4 rounded-2xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display font-bold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
          >
            <span>{step === 2 ? 'Get Started' : 'Continue'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
