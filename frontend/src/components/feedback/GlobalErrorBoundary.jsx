import React from 'react';
import { AlertOctagon, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { storage } from '@/utils/storage';

export class GlobalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[GlobalErrorBoundary] Uncaught React exception:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetState = () => {
    storage.clear();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-screen flex items-center justify-center p-4 bg-background font-sans relative">
          <div className="max-w-lg w-full rounded-xl p-6 sm:p-8 space-y-5 border border-border bg-card shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-destructive/10 border border-destructive/30 flex items-center justify-center text-destructive">
                <AlertOctagon className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] uppercase font-semibold tracking-wider text-destructive">
                  Application Exception
                </span>
                <h2 className="text-xl font-semibold text-foreground mt-0.5">
                  Something went wrong
                </h2>
              </div>
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed">
              A runtime component failed to render. You can reload the application or reset cached local data.
            </p>

            <div role="alert" className="p-3.5 rounded-[12px] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] text-xs font-mono overflow-x-auto max-h-40 border border-[var(--color-border)]">
              <p className="font-medium text-destructive">{this.state.error?.toString()}</p>
              {this.state.errorInfo?.componentStack && (
                <pre className="text-[10px] opacity-70 mt-1">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button
                variant="primary"
                size="sm"
                onClick={this.handleReload}
                icon={RefreshCw}
              >
                Reload Page
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={this.handleResetState}
                icon={RotateCcw}
              >
                Clear Data &amp; Reset
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
