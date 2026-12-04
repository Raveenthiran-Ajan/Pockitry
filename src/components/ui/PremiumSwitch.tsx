interface PremiumSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}

export function PremiumSwitch({ checked, onChange, label }: PremiumSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
        checked ? 'bg-[var(--brand-primary)]' : 'bg-[var(--border-subtle)]'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}
