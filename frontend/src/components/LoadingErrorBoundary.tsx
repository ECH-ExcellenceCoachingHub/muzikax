'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import StatusScreen, { isChunkLoadError, reloadOnceForChunkError } from './StatusScreen';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class LoadingErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Loading error:', error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      if (reloadOnceForChunkError(this.state.error)) return null;

      return (
        <StatusScreen
          fullscreen
          eyebrow="Something went wrong"
          title={isChunkLoadError(this.state.error) ? "MuzikaX was updated" : "MuzikaX didn't load"}
          message={
            isChunkLoadError(this.state.error)
              ? "A newer version is ready. Reload the page to keep listening."
              : "Check your connection and reload. If it keeps happening, clear your browser cache or try another browser."
          }
          detail={process.env.NODE_ENV === 'development' ? this.state.error?.toString() : undefined}
          primary={{ label: 'Reload', onClick: this.handleRetry }}
          secondary={[{ label: 'Go back', onClick: () => window.history.back() }]}
        />
      );
    }

    return this.props.children;
  }
}

export default LoadingErrorBoundary;
