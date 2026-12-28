import type { ReactNode } from 'react';

export type FeedbackTone = 'info' | 'success' | 'warning' | 'error';

const TONE_META: Record<FeedbackTone, { icon: string; label: string }> = {
  info: { icon: 'ℹ️', label: 'Info' },
  success: { icon: '✓', label: 'Success' },
  warning: { icon: '⚠️', label: 'Notice' },
  error: { icon: '⛔', label: 'Error' },
};

export interface AlertBannerProps {
  tone?: FeedbackTone;
  title?: string;
  children: ReactNode;
  onDismiss?: () => void;
}

export function AlertBanner({ tone = 'info', title, children, onDismiss }: AlertBannerProps) {
  const meta = TONE_META[tone];
  const role = tone === 'error' || tone === 'warning' ? 'alert' : 'status';

  return (
    <div className={`bh-alert bh-alert--${tone}`} role={role}>
      <span className="bh-alert-icon" aria-hidden="true">
        {meta.icon}
      </span>
      <div className="bh-alert-content">
        <strong className="bh-alert-title">{title ?? meta.label}</strong>
        <div className="bh-alert-body">{children}</div>
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="bh-alert-dismiss bhojora-focusable"
          aria-label={`Dismiss ${meta.label.toLowerCase()} message`}
          onClick={onDismiss}
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}

export interface ToastMessage {
  id: string;
  tone: FeedbackTone;
  message: string;
  title?: string;
}

export interface ToastRegionProps {
  toasts: readonly ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastRegion({ toasts, onDismiss }: ToastRegionProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="bh-toast-region" aria-live="polite" aria-label="Notifications">
      {toasts.map((toast) => (
        <AlertBanner
          key={toast.id}
          tone={toast.tone}
          title={toast.title}
          onDismiss={() => onDismiss(toast.id)}
        >
          {toast.message}
        </AlertBanner>
      ))}
    </div>
  );
}
