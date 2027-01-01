import { useEffect, useRef } from 'react';

export const STANDARD_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const ADMIN_IDLE_TIMEOUT_MS = 15 * 60 * 1000;

export interface UseIdleLogoutOptions {
  enabled: boolean;
  timeoutMs: number;
  onSaveDraft?: () => void;
  onLogout: () => void;
}

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;

export function createIdleLogoutController(options: {
  timeoutMs: number;
  onSaveDraft?: () => void;
  onLogout: () => void;
}) {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const clear = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const reset = () => {
    if (stopped) return;
    clear();
    timerId = setTimeout(() => {
      timerId = null;
      if (stopped) return;
      try {
        options.onSaveDraft?.();
      } catch {
        // Never block forced idle logout if sessionStorage is unavailable
      }
      options.onLogout();
    }, options.timeoutMs);
  };

  const stop = () => {
    stopped = true;
    clear();
  };

  return { reset, stop };
}

export function useIdleLogout({
  enabled,
  timeoutMs,
  onSaveDraft,
  onLogout,
}: UseIdleLogoutOptions): void {
  const saveDraftRef = useRef(onSaveDraft);
  const logoutRef = useRef(onLogout);
  saveDraftRef.current = onSaveDraft;
  logoutRef.current = onLogout;

  useEffect(() => {
    if (!enabled) return;

    const controller = createIdleLogoutController({
      timeoutMs,
      onSaveDraft: () => saveDraftRef.current?.(),
      onLogout: () => logoutRef.current(),
    });

    const handleActivity = () => controller.reset();
    controller.reset();

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, { passive: true });
    }

    return () => {
      controller.stop();
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity);
      }
    };
  }, [enabled, timeoutMs]);
}
