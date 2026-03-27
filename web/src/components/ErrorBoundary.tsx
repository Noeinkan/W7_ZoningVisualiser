"use client";

import { Component, ErrorInfo, ReactNode } from "react";

type Props = {
  children: ReactNode;
  fallbackMessage: string;
};

type State = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Captured by ErrorBoundary", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card">
          <h3 style={{ margin: "0 0 0.35rem" }}>Something went wrong</h3>
          <p className="label">{this.props.fallbackMessage}</p>
        </div>
      );
    }
    return this.props.children;
  }
}
