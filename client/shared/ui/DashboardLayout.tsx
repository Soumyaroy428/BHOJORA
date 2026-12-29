import type { ReactNode } from 'react';

export interface DashboardTabItem {
  id: string;
  label: string;
  href?: string;
}

export interface DashboardShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  tabs?: readonly DashboardTabItem[];
  activeTabId?: string;
  onSelectTab?: (id: string) => void;
  sidebar?: ReactNode;
  children: ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  actions,
  tabs,
  activeTabId,
  onSelectTab,
  sidebar,
  children,
}: DashboardShellProps) {
  return (
    <div className="bh-dash">
      <header className="bh-dash-header">
        <div className="bhojora-container bh-dash-header-inner">
          <div>
            <h1 className="bh-dash-title">{title}</h1>
            {subtitle ? <p className="bh-dash-subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="bhojora-cluster">{actions}</div> : null}
        </div>

        {tabs && tabs.length > 0 ? (
          <nav className="bhojora-container bh-dash-tabs" aria-label={`${title} sections`}>
            {tabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              return tab.href ? (
                <a
                  key={tab.id}
                  href={tab.href}
                  className="bh-dash-tab bhojora-focusable"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(event) => {
                    if (onSelectTab) {
                      event.preventDefault();
                      onSelectTab(tab.id);
                    }
                  }}
                >
                  {tab.label}
                </a>
              ) : (
                <button
                  key={tab.id}
                  type="button"
                  className="bh-dash-tab bhojora-focusable"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab?.(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        ) : null}
      </header>

      <div
        className={`bhojora-container bh-dash-body ${sidebar ? 'bh-dash-body--split' : ''}`.trim()}
      >
        {sidebar ? <aside className="bh-dash-sidebar">{sidebar}</aside> : null}
        <main className="bh-dash-main">{children}</main>
      </div>
    </div>
  );
}

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'success' | 'accent' | 'danger';
}

export function StatCard({ label, value, hint, tone = 'default' }: StatCardProps) {
  return (
    <div className={`bh-stat bh-stat--${tone}`}>
      <span className="bh-stat-label">{label}</span>
      <strong className="bh-stat-value bhojora-tabular">{value}</strong>
      {hint ? <span className="bh-stat-hint">{hint}</span> : null}
    </div>
  );
}
