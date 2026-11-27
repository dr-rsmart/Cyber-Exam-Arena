import React from 'react';
import { reportTelemetry } from '../game/telemetry';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportTelemetry('runtime', 'error', 'Unhandled React render error', {
      message: error?.message,
      componentStack: info?.componentStack,
    });
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#030C15] text-[#F2EEE6] p-8 text-center">
          <div className="max-w-md border border-[#D1B675]/30 bg-[#07182A]/90 rounded-xl p-6 shadow-2xl">
            <p className="font-editorial text-2xl text-[#D1B675] mb-2">
              Arena Relay Interrupted
            </p>
            <p className="text-sm text-[#F2EEE6]/70 mb-5">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-lg bg-[#3DC5BD] text-[#030C15] font-semibold text-sm hover:bg-[#5AD6CE] transition-colors cursor-pointer"
            >
              Reboot Arena
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
