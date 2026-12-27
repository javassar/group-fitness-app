import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Top-level safety net so unexpected render errors show a friendly recovery card
 * instead of a blank screen in the standalone PWA.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Uncaught app error:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="screen-center" role="alert">
          <div className="screen-card">
            <h1 className="screen-title">Something went wrong</h1>
            <p className="screen-subtitle">
              The app ran into an unexpected error. Reload to pick up where you left off.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={this.handleReload}
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
