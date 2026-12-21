import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBackHandler } from '../../hooks/useBackHandler';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, subtitle, children }: BottomSheetProps) {
  useBackHandler(open, onClose, 20);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] animate-fadeIn sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-full sm:max-w-[460px] max-h-[88dvh] bg-[var(--bg-surface)] text-[var(--text-primary)] rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-[var(--border-subtle)] flex flex-col overflow-hidden animate-sheet-up pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="pt-2.5 pb-0.5 flex justify-center sm:hidden">
          <div className="w-9 h-1 rounded-full bg-[var(--border-subtle)]" />
        </div>

        {/* Header */}
        <div className="px-4 pt-2.5 pb-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold tracking-tight">{title}</h2>
            {subtitle && (
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-4 py-3.5 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </div>
    </div>
  );
}
