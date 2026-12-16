"use client";

import { Component, ErrorInfo, ReactNode } from "react";
import StatusScreen, { reloadOnceForChunkError } from "../StatusScreen";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class AudioPlayerErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("AudioPlayer Error Boundary caught an error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      if (reloadOnceForChunkError(this.state.error)) return null;

      return (
        <StatusScreen
          eyebrow="Player"
          title="The player didn't load"
          message="Reload the page to start listening again."
          detail={process.env.NODE_ENV === "development" ? this.state.error?.toString() : undefined}
          primary={{ label: "Reload", onClick: () => window.location.reload() }}
          secondary={[{ label: "Home", href: "/" }]}
        />
      );
    }

    return this.props.children;
  }
}
