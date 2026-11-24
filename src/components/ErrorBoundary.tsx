import { Component, type ErrorInfo, type ReactNode } from 'react';
import { CatRestIcon } from './ui/BauhausIllustrations';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F4EE] p-6 text-[#111111]">
          <div className="w-full max-w-md border-2 border-[#111111] bg-[#F6F4EE] p-6 device-frame-shadow">
            <CatRestIcon className="h-10 w-12" />
            <p className="mt-3 font-mono-label text-[11px] tracking-[0.2em] text-[#777777] uppercase">
              SYSTEM NOTICE
            </p>
            <h1 className="mt-1 font-display text-xl font-bold">
              Something went wrong
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#333333] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-5 border border-[#111111] bg-[#111111] px-4 py-2 font-mono-label text-[11px] uppercase tracking-[0.14em] text-[#F6F4EE] hover:bg-[#333333] cursor-pointer"
            >
              Reload Board
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
