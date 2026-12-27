import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** A blank window is unacceptable in a classroom: show what failed instead of nothing. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[vclass] render failed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: 24, fontFamily: 'var(--ui-font)', color: 'var(--text)' }}>
        <h2 style={{ margin: '0 0 8px' }}>Something broke / কিছু সমস্যা হয়েছে</h2>
        <pre style={{ whiteSpace: 'pre-wrap', color: '#ffb4bd' }}>{this.state.error.message}</pre>
        <button onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
