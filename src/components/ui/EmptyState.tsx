import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl p-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center flex flex-col items-center">
      <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface-muted)] text-[var(--brand-primary)] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="font-display text-base font-semibold">{title}</h3>
      <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-[260px] leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
