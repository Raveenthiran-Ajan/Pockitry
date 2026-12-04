import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnchoredPopover } from './AnchoredPopover';
import { formatDate, getTodayISO } from '../../utils/formatters';
import { useSettings } from '../../hooks/useSettings';

interface PremiumDatePickerProps {
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  clearable?: boolean;
  compact?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_RANGE = Array.from({ length: CURRENT_YEAR - 2015 + 1 }, (_, i) => 2015 + i);

export function PremiumDatePicker({
  label = 'Select Date',
  value,
  onChange,
  placeholder = 'Choose date',
  clearable = false,
  compact = false,
}: PremiumDatePickerProps) {
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'days' | 'yearMonth'>('days');

  const todayISO = getTodayISO();
  const [viewYear, setViewYear] = useState(() => Number(todayISO.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(todayISO.slice(5, 7)) - 1);

  const yearListRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  const openPicker = () => {
    // Always open showing Today's month/year if no value, or selected date's month/year
    const base = value || getTodayISO();
    setViewYear(Number(base.slice(0, 4)));
    setViewMonth(Number(base.slice(5, 7)) - 1);
    setMode('days');
    setOpen(true);
  };

  useEffect(() => {
    if (open && mode === 'yearMonth' && yearListRef.current) {
      const activeBtn = yearListRef.current.querySelector('[data-active="true"]');
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }, [open, mode]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarDays = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectQuick = (deltaDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + deltaDays);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    onChange(iso);
    setOpen(false);
  };

  return (
    <>
      <div ref={triggerRef} className="relative flex items-center">
        <button
          type="button"
          onClick={openPicker}
          className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left transition active:scale-[0.99] cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Calendar className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
            <span className={`truncate font-medium tabular-nums ${value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
              {value ? formatDate(value, settings.dateFormat) : placeholder}
            </span>
          </span>
        </button>
        {clearable && value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            aria-label="Clear date"
            className="absolute right-2 w-6 h-6 rounded-full bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <AnchoredPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        title={label}
        minWidth={310}
        maxWidth={350}
        maxPanelHeight={430}
        preferBelowMin={310}
      >
        <div className="space-y-3">
          {/* Quick Select Chips */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => selectQuick(0)}
              className="px-3 py-1.5 rounded-full bg-[var(--brand-soft)]/50 text-[var(--brand-primary)] text-xs font-semibold cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => selectQuick(-1)}
              className="px-3 py-1.5 rounded-full bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer"
            >
              Yesterday
            </button>
            {clearable && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="ml-auto px-3 py-1.5 rounded-full bg-[var(--status-expense)]/10 text-[var(--status-expense)] text-xs font-semibold cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {mode === 'yearMonth' ? (
            /* 1-Column Rolling Years + 2-Column Months */
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Select Year &amp; Month
                </span>
                <button
                  type="button"
                  onClick={() => setMode('days')}
                  className="text-xs font-semibold text-[var(--brand-primary)] cursor-pointer"
                >
                  Back to Dates
                </button>
              </div>

              <div className="grid grid-cols-[96px_1fr] gap-3 items-stretch">
                {/* 1 Column Rolling Years (matches Month grid height) */}
                <div className="relative">
                  <div
                    ref={yearListRef}
                    className="absolute inset-0 overflow-y-auto snap-y snap-mandatory rounded-2xl bg-[var(--bg-surface-muted)] p-1.5 space-y-1"
                  >
                    {YEAR_RANGE.map((yr) => {
                      const active = yr === viewYear;
                      return (
                        <button
                          key={yr}
                          type="button"
                          data-active={active}
                          onClick={() => setViewYear(yr)}
                          className={`w-full py-2 rounded-xl text-sm font-bold tabular-nums snap-center transition cursor-pointer ${
                            active
                              ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2 Columns Months */}
                <div className="grid grid-cols-2 gap-2">
                  {MONTHS_SHORT.map((mName, idx) => {
                    const active = idx === viewMonth;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setViewMonth(idx);
                          setMode('days');
                        }}
                        className={`py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                            : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-85'
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* Day Grid View */
            <div className="space-y-3">
              {/* Month/Year Header with Year+Month Picker Trigger */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className="w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setMode('yearMonth')}
                  className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface-muted)] font-display text-sm font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                >
                  <span>
                    {MONTHS_LONG[viewMonth]} {viewYear}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[var(--brand-primary)]" />
                </button>

                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="Next month"
                  className="w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Weekday Labels & Days Grid */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((w) => (
                  <span key={w} className="text-[12.5px] font-semibold text-[var(--text-muted)] py-1">
                    {w}
                  </span>
                ))}

                {calendarDays.map((cell, idx) => {
                  if (!cell.day || !cell.iso) {
                    return <div key={`empty-${idx}`} className="h-10" />;
                  }
                  const isSelected = cell.iso === value;
                  const isToday = cell.iso === todayISO;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => {
                        onChange(cell.iso!);
                        setOpen(false);
                      }}
                      className={`h-10 rounded-xl text-sm font-semibold tabular-nums transition flex items-center justify-center cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                          : isToday
                            ? 'bg-[var(--brand-soft)]/60 text-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]/40'
                            : 'hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                      }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </AnchoredPopover>
    </>
  );
}
