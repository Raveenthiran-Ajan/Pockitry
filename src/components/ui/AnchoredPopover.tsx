import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackHandler } from '../../hooks/useBackHandler';

interface AnchoredPopoverProps {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  title?: string;
  minWidth?: number;
  maxWidth?: number;
  maxPanelHeight?: number;
  preferBelowMin?: number;
  children: ReactNode;
}

interface PopoverStyle {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

function computePosition(
  el: HTMLElement | null,
  minWidth: number,
  maxWidth: number,
  maxPanelHeight: number,
  preferBelowMin: number
): PopoverStyle {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;
  const gap = 6;

  if (!el) {
    const width = Math.min(maxWidth, vw - margin * 2);
    return {
      left: Math.max(margin, (vw - width) / 2),
      width,
      top: Math.max(margin, vh * 0.18),
      maxHeight: Math.min(maxPanelHeight, vh - margin * 2),
    };
  }

  const rect = el.getBoundingClientRect();
  const width = Math.min(Math.max(rect.width, minWidth), maxWidth, vw - margin * 2);
  const left = Math.min(Math.max(margin, rect.left), vw - width - margin);

  const spaceBelow = Math.max(140, vh - rect.bottom - gap - margin);
  const spaceAbove = Math.max(140, rect.top - gap - margin);

  if (spaceBelow >= preferBelowMin || spaceBelow >= spaceAbove) {
    return {
      left,
      width,
      top: Math.max(margin, rect.bottom + gap),
      maxHeight: Math.min(maxPanelHeight, spaceBelow),
    };
  }

  return {
    left,
    width,
    bottom: Math.max(margin, vh - rect.top + gap),
    maxHeight: Math.min(maxPanelHeight, spaceAbove),
  };
}

export function AnchoredPopover({
  open,
  onClose,
  anchorRef,
  title,
  minWidth = 260,
  maxWidth = 360,
  maxPanelHeight = 440,
  preferBelowMin = 250,
  children,
}: AnchoredPopoverProps) {
  const [pos, setPos] = useState<PopoverStyle | null>(null);

  useBackHandler(open, onClose, 40);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      setPos(computePosition(anchorRef.current, minWidth, maxWidth, maxPanelHeight, preferBelowMin));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open, anchorRef, minWidth, maxWidth, maxPanelHeight, preferBelowMin]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !pos) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] bg-slate-950/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Popup'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          left: pos.left,
          width: pos.width,
          top: pos.top,
          bottom: pos.bottom,
          maxHeight: pos.maxHeight,
        }}
        className="fixed bg-[var(--bg-surface)] text-[var(--text-primary)] rounded-2xl shadow-2xl border border-[var(--border-subtle)] flex flex-col overflow-hidden animate-screen-in"
      >
        {title && (
          <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
            <h2 className="font-display text-sm font-bold tracking-tight">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-7 h-7 rounded-lg bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="p-3 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
