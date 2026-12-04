import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { AnchoredPopover } from './AnchoredPopover';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  keywords?: string;
  icon?: ReactNode;
}

interface PremiumSelectProps<T extends string = string> {
  label?: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function PremiumSelect<T extends string = string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  disabled = false,
  compact = false,
  searchable = false,
  searchPlaceholder = 'Search...',
}: PremiumSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = options.find((o) => o.value === value);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.description?.toLowerCase().includes(q) ?? false) ||
        (opt.keywords?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [options, query]);

  const handleOpen = () => {
    setQuery('');
    setOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left transition active:scale-[0.99] disabled:opacity-60 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.icon && <span className="shrink-0">{selected.icon}</span>}
          <span className={`truncate font-medium ${selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
            {selected?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
      </button>

      <AnchoredPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        title={label || 'Select Option'}
        minWidth={260}
        maxWidth={400}
        maxPanelHeight={380}
      >
        <div className="space-y-3">
          {searchable && (
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                autoFocus
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--brand-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            {filteredOptions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-6">
                No matching options found.
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full p-3 rounded-2xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--brand-soft)]/50 border border-[var(--brand-primary)]/40'
                        : 'bg-[var(--bg-surface-muted)]/60 border border-transparent hover:bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${isSelected ? 'text-[var(--brand-primary)]' : ''}`}>
                          {opt.label}
                        </p>
                        {opt.description && (
                          <p className="text-xs text-[var(--text-muted)] truncate">
                            {opt.description}
                          </p>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-[var(--brand-primary)] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </AnchoredPopover>
    </>
  );
}
