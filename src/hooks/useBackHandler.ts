import { useEffect, useRef } from 'react';

type BackEntry = {
  id: symbol;
  priority: number;
  order: number;
  handler: () => void;
};

declare global {
  interface Window {
    __pockitryHandleBack?: () => boolean;
  }
}

let seq = 0;
const entries: BackEntry[] = [];
let webListenersInitialized = false;

function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function getTopEntry(): BackEntry | undefined {
  if (entries.length === 0) return undefined;
  let top = entries[0];
  for (let i = 1; i < entries.length; i++) {
    const cur = entries[i];
    if (cur.priority > top.priority || (cur.priority === top.priority && cur.order > top.order)) {
      top = cur;
    }
  }
  return top;
}

/**
 * Executes the highest-priority active back handler.
 * Returns true if a handler consumed the back press, or false if the app is at root (Home tab) and may exit.
 */
export function handleBackNavigation(): boolean {
  const top = getTopEntry();
  if (!top) return false;
  top.handler();
  return true;
}

function ensureGlobalBackBindings(): void {
  if (typeof window === 'undefined') return;
  window.__pockitryHandleBack = handleBackNavigation;

  if (webListenersInitialized || isNativeCapacitor()) return;
  webListenersInitialized = true;

  window.addEventListener('popstate', () => {
    const handled = handleBackNavigation();
    if (handled) {
      // Wait for React to commit state updates; if more back states remain, keep the history guard active.
      window.setTimeout(() => {
        if (entries.length > 0 && window.history.state?.pockitryBackGuard !== true) {
          window.history.pushState({ pockitryBackGuard: true }, '');
        }
      }, 0);
    }
  });
}

ensureGlobalBackBindings();

/**
 * Registers a back-button handler while `active` is true.
 * Higher `priority` handlers run before lower ones (e.g. popovers > inner forms > bottom sheets > subviews > tabs).
 */
export function useBackHandler(active: boolean, onBack: () => void, priority = 0): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    ensureGlobalBackBindings();
    if (!active) return;

    const wasEmpty = entries.length === 0;
    const id = Symbol('back-handler');
    entries.push({
      id,
      priority,
      order: ++seq,
      handler: () => onBackRef.current(),
    });

    if (wasEmpty && !isNativeCapacitor() && window.history.state?.pockitryBackGuard !== true) {
      window.history.pushState({ pockitryBackGuard: true }, '');
    }

    return () => {
      const idx = entries.findIndex((e) => e.id === id);
      if (idx !== -1) entries.splice(idx, 1);
    };
  }, [active, priority]);
}
