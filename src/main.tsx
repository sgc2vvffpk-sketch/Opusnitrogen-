import { Component, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className="flame-glass max-w-md rounded-3xl p-6 text-center space-y-3">
            <h1 className="text-lg font-semibold">opusAi encountered a display error</h1>
            <p className="text-sm text-(--muted)">
              {this.state.error.message || 'An unexpected rendering issue occurred.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => this.setState({ error: null })}
                className="rounded-full bg-(--accent) px-4 py-2 text-xs font-semibold text-(--accent-ink)"
              >
                Recover Workspace
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-full border border-(--gl) bg-(--field) px-4 py-2 text-xs font-medium"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
