export interface SkeletonBlockProps {
  width?: string;
  height?: string;
  radius?: 'sm' | 'md' | 'lg' | 'full';
  className?: string;
}

export function SkeletonBlock({
  width = '100%',
  height = '16px',
  radius = 'md',
  className = '',
}: SkeletonBlockProps) {
  return (
    <span
      className={`bh-skeleton bh-skeleton--${radius} ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="bh-skeleton-card" aria-hidden="true">
      <SkeletonBlock height="148px" radius="lg" />
      <SkeletonBlock width="68%" height="18px" />
      <SkeletonBlock width="46%" height="14px" />
      <SkeletonBlock width="34%" height="14px" />
    </div>
  );
}

export interface LoadingIndicatorProps {
  label?: string;
  inline?: boolean;
}

export function LoadingIndicator({ label = 'Loading…', inline = false }: LoadingIndicatorProps) {
  return (
    <div
      className={`bh-loading ${inline ? 'bh-loading--inline' : ''}`.trim()}
      role="status"
      aria-live="polite"
    >
      <span className="bh-loading-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
