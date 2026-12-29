export interface MobileNavItem {
  id: string;
  label: string;
  icon: string;
  href?: string;
  badgeCount?: number;
}

export interface MobileBottomNavProps {
  items: readonly MobileNavItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
}

export function MobileBottomNav({
  items,
  activeId,
  onSelect,
  ariaLabel = 'Mobile bottom navigation',
}: MobileBottomNavProps) {
  return (
    <nav className="bh-bottom-nav" aria-label={ariaLabel}>
      {items.map((item) => {
        const isActive = item.id === activeId;
        const badge =
          typeof item.badgeCount === 'number' && item.badgeCount > 0
            ? item.badgeCount > 99
              ? '99+'
              : String(item.badgeCount)
            : null;
        const content = (
          <>
            <span className="bh-bottom-nav-icon" aria-hidden="true">
              {item.icon}
              {badge ? <span className="bh-bottom-nav-badge bhojora-tabular">{badge}</span> : null}
            </span>
            <span className="bh-bottom-nav-label">{item.label}</span>
          </>
        );

        return item.href ? (
          <a
            key={item.id}
            href={item.href}
            className="bh-bottom-nav-item bhojora-focusable"
            aria-current={isActive ? 'page' : undefined}
            onClick={(event) => {
              if (onSelect) {
                event.preventDefault();
                onSelect(item.id);
              }
            }}
          >
            {content}
          </a>
        ) : (
          <button
            key={item.id}
            type="button"
            className="bh-bottom-nav-item bhojora-focusable"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect?.(item.id)}
          >
            {content}
          </button>
        );
      })}
    </nav>
  );
}
