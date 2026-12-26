import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ServerCrash, RefreshCw, Terminal, ChevronDown, ChevronUp, WifiOff } from 'lucide-react';
import { storage } from '@/utils/storage';

export function ServerFailureView({ error, onRetry, onEnableOffline, isRetrying }) {
  const [showDetails, setShowDetails] = useState(false);

  const handleClearCacheAndReload = () => {
    storage.clear();
    window.location.reload();
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center p-4 bg-background font-sans relative">
      <div className="max-w-xl w-full rounded-xl p-6 sm:p-8 space-y-6 border border-border bg-card shadow-sm">
        {/* Header Icon */}
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-destructive/10 border border-destructive/30 flex items-center justify-center text-destructive">
            <ServerCrash className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-destructive" />
              <span className="text-[11px] uppercase tracking-wider text-destructive font-semibold">
                Global Failure Handler
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-foreground mt-0.5 tracking-tight">
              Backend Service Unavailable
            </h1>
          </div>
        </div>

        {/* Informative Explanation */}
        <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
          <p>
            The application could not establish a connection to the backend API at{' '}
            <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-foreground text-xs">
              {typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '/api/v1'}
            </code>
            .
          </p>
          {typeof window !== 'undefined' &&
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? (
            <p className="text-xs text-muted-foreground/80">
              Ensure your backend server is running (<kbd className="px-1.5 py-0.5 rounded bg-muted text-foreground">npm run dev</kbd> in <code className="text-foreground">backend/</code>) and your database connection string in <code className="text-foreground">.env</code> is reachable.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground/80">
              The cloud backend server may be sleeping after inactivity or restarting. Click <strong>Retry Connection</strong> to wake it up — this usually takes 30–50 seconds.
            </p>
          )}
        </div>

        {/* Diagnostics Accordion */}
        <div className="rounded-lg border border-border overflow-hidden bg-muted/40">
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs text-foreground font-medium hover:bg-muted/60 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-muted-foreground" />
              Diagnostic Logs &amp; Stack
            </span>
            {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showDetails && (
            <div className="p-4 border-t border-[var(--color-border)] text-xs font-mono space-y-1.5 bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] overflow-x-auto max-h-48">
              <p className="text-destructive font-semibold">Error: {error?.message || 'Connection Refused'}</p>
              {error?.status && <p>HTTP Status: {error.status}</p>}
              {error?.endpoint && <p>Endpoint: /api/v1/{error.endpoint}</p>}
              {error?.details && (
                <pre className="text-[11px] whitespace-pre-wrap mt-1">
                  {typeof error.details === 'object' ? JSON.stringify(error.details, null, 2) : error.details}
                </pre>
              )}
              <p className="text-[10px] opacity-60 mt-2">Timestamp: {new Date().toISOString()}</p>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <Button
            variant="primary"
            size="md"
            onClick={onRetry}
            isLoading={isRetrying}
            className="w-full sm:w-auto"
            icon={RefreshCw}
          >
            {isRetrying ? 'Checking Health...' : 'Retry Connection'}
          </Button>

          {onEnableOffline && (
            <Button
              variant="secondary"
              size="md"
              onClick={onEnableOffline}
              className="w-full sm:w-auto"
              icon={WifiOff}
            >
              Work in Offline Mode
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearCacheAndReload}
            className="w-full sm:w-auto sm:ml-auto text-xs text-muted-foreground hover:text-foreground"
          >
            Reset Cache
          </Button>
        </div>
      </div>
    </div>
  );
}
