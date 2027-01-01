/**
 * Item 4 — Shared Element / View Transition helper (Zero External Dependencies).
 * Uses the native View Transitions API when supported and reduced motion is off.
 * Falls back immediately to running the DOM update normally on unsupported browsers.
 */
export function runWithViewTransition(update: () => void): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    update();
    return;
  }

  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (prefersReduced || typeof docWithVT.startViewTransition !== 'function') {
    update();
    return;
  }

  try {
    docWithVT.startViewTransition(update);
  } catch {
    update();
  }
}
