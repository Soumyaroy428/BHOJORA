import { useEffect, useId, useState, type ReactNode } from 'react';

export interface ResponsiveNavItem {
  label: string;
  href: string;
  active?: boolean;
  onClick?: () => void;
}

export interface ResponsiveNavProps {
  brandName: string;
  brandSubtitle?: string;
  brandHref?: string;
  logoSrc?: string;
  items: readonly ResponsiveNavItem[];
  actions?: ReactNode;
  ariaLabel?: string;
}

export function ResponsiveNav({
  brandName,
  brandSubtitle,
  brandHref = '/',
  logoSrc = './logo.png',
  items,
  actions,
  ariaLabel = 'Primary navigation',
}: ResponsiveNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header className="bh-nav">
      <div className="bhojora-container bh-nav-inner">
        <a href={brandHref} className="bh-nav-brand bhojora-focusable">
          <img src={logoSrc} alt={`${brandName} logo`} width={34} height={34} />
          <span>
            {brandName}
            {brandSubtitle ? <span className="bh-nav-brand-sub">{brandSubtitle}</span> : null}
          </span>
        </a>

        <nav className="bh-nav-links" aria-label={ariaLabel}>
          {items.map((item) => (
            <a
              key={item.href + item.label}
              href={item.href}
              className="bh-nav-link bhojora-focusable"
              aria-current={item.active ? 'page' : undefined}
              onClick={(event) => {
                if (item.onClick) {
                  event.preventDefault();
                  item.onClick();
                }
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="bh-nav-actions">
          {actions}
          <button
            type="button"
            className="bh-nav-toggle bhojora-focusable"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls={drawerId}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav id={drawerId} className="bh-nav-drawer" aria-label={`${ariaLabel} mobile menu`}>
          {items.map((item) => (
            <a
              key={item.href + item.label}
              href={item.href}
              className="bh-nav-link bhojora-focusable"
              aria-current={item.active ? 'page' : undefined}
              onClick={(event) => {
                setMenuOpen(false);
                if (item.onClick) {
                  event.preventDefault();
                  item.onClick();
                }
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
