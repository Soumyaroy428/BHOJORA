import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface AppErrorBoundaryProps {
  appName: string;
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/**
 * Shared accessible error boundary for Bhojora web SPAs (CP-14.03).
 * Uses DESIGN.md coastal Bengal palette so recovery renders even if page CSS fails.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public override state: AppErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[${this.props.appName}] Uncaught render error:`, error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          backgroundColor: '#F7F1E6',
          color: '#1F1B18',
          fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        <section
          style={{
            maxWidth: '440px',
            width: '100%',
            backgroundColor: '#FFFCF8',
            border: '1px solid #DDD5CD',
            borderRadius: '16px',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              margin: '0 0 8px',
              fontSize: '0.82rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: '#8D352A',
            }}
          >
            {this.props.appName}
          </p>
          <h1 style={{ margin: '0 0 10px', fontSize: '1.35rem', color: '#1F1B18' }}>
            Something went wrong
          </h1>
          <p style={{ margin: '0 0 20px', fontSize: '0.95rem', lineHeight: 1.5, color: '#564E48' }}>
            An unexpected display error occurred. Reload the page to continue safely without losing
            server-saved orders or balances.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            style={{
              backgroundColor: '#8D352A',
              color: '#FFFCF8',
              border: 'none',
              borderRadius: '10px',
              padding: '12px 20px',
              fontSize: '0.95rem',
              fontWeight: 700,
              cursor: 'pointer',
              minHeight: '44px',
            }}
          >
            Reload Page
          </button>
        </section>
      </main>
    );
  }
}
