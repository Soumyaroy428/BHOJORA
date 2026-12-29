import type { ReactNode } from 'react';
import { Button } from './FormControls';

export interface EmptyStateProps {
  icon?: string;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon = '🍽️', title, description, action }: EmptyStateProps) {
  return (
    <section className="bh-state" aria-label={title}>
      <span className="bh-state-icon" aria-hidden="true">
        {icon}
      </span>
      <h3 className="bh-state-title">{title}</h3>
      <p className="bh-state-desc">{description}</p>
      {action ? <div className="bh-state-action">{action}</div> : null}
    </section>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  retryLabel = 'Try again',
  onRetry,
}: ErrorStateProps) {
  return (
    <section className="bh-state bh-state--error" role="alert">
      <span className="bh-state-icon" aria-hidden="true">
        ⛔
      </span>
      <h3 className="bh-state-title">{title}</h3>
      <p className="bh-state-desc">{message}</p>
      {onRetry ? (
        <div className="bh-state-action">
          <Button variant="secondary" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
