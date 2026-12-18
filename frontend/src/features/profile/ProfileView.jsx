import React, { useState, useEffect, useCallback } from 'react';
import { HardDrive, Link2, Unlink, RefreshCw, ShieldCheck, Activity } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { driveService } from '@/services/driveService';
import { bybitService } from '@/services/bybitService';
import { formatCurrency } from '@/utils/formatters';

export function ProfileView({
  driveStatus: initialDriveStatus,
  onDriveStatusChange,
  tradesCount = 0,
  patternsCount = 0,
}) {
  const [drive, setDrive] = useState(
    initialDriveStatus || { connected: false, checking: true, folderId: null }
  );
  const [bybit, setBybit] = useState({ connected: false, checking: true, environment: 'live', balance: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refreshStatus = useCallback(async () => {
    setError('');
    try {
      const [driveRes, bybitRes] = await Promise.all([
        driveService.getStatus(),
        bybitService.getStatus(),
      ]);
      const nextDrive = {
        connected: Boolean(driveRes?.connected),
        checking: false,
        folderId: driveRes?.folderId || null,
      };
      setDrive(nextDrive);
      onDriveStatusChange?.(nextDrive);
      setBybit({
        connected: Boolean(bybitRes?.connected),
        checking: false,
        environment: bybitRes?.environment || 'demo',
        balance: bybitRes?.balance || null,
      });
    } catch (err) {
      setError(err.message || 'Failed to load integration status.');
      setDrive((prev) => ({ ...prev, checking: false }));
      setBybit((prev) => ({ ...prev, checking: false }));
    }
  }, [onDriveStatusChange]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const handleConnectDrive = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const authUrl = await driveService.getAuthUrl();
      if (!authUrl) throw new Error('Unable to retrieve Google Drive authorization URL.');
      window.location.href = authUrl;
    } catch (err) {
      setError(err.message || 'Failed to start Google Drive connection.');
      setBusy(false);
    }
  };

  const handleDisconnectDrive = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const ok = await driveService.disconnect();
      if (!ok) throw new Error('Failed to disconnect Google Drive.');
      const nextDrive = { connected: false, checking: false, folderId: drive.folderId };
      setDrive(nextDrive);
      onDriveStatusChange?.(nextDrive);
      setNotice('Google Drive disconnected.');
    } catch (err) {
      setError(err.message || 'Failed to disconnect Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] md:text-[36px] leading-[34px] md:leading-[42px] font-bold tracking-[-0.025em] text-foreground">
            Profile &amp; Integrations
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground mt-1">
            Manage your Google Drive chart storage connection and account status.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={RefreshCw}
          onClick={refreshStatus}
          disabled={busy}
        >
          Refresh Status
        </Button>
      </section>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      )}
      {notice && (
        <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Drive Connection Card */}
        <Card className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
                <HardDrive className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground tracking-tight">
                  Google Drive Storage
                </h2>
                <p className="text-xs text-muted-foreground">
                  Stores Trade Journal, Day Notes, and Macro chart screenshots privately.
                </p>
              </div>
            </div>
            <Badge variant={drive.connected ? 'profit' : 'loss'}>
              {drive.checking ? 'Checking...' : drive.connected ? 'Connected' : 'Not Connected'}
            </Badge>
          </div>

          <div className="rounded-lg border border-border bg-surface-low p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Sync Status</span>
              <span className="font-medium text-foreground">
                {drive.connected ? 'Active — ready to upload & stream charts' : 'Authorization required'}
              </span>
            </div>
            {drive.folderId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Root Folder ID</span>
                <span className="font-mono text-foreground truncate max-w-[220px]" title={drive.folderId}>
                  {drive.folderId}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {drive.connected ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Link2}
                  onClick={handleConnectDrive}
                  isLoading={busy}
                >
                  Reconnect Google Drive
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={Unlink}
                  onClick={handleDisconnectDrive}
                  isLoading={busy}
                >
                  Disconnect
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="sm"
                icon={Link2}
                onClick={handleConnectDrive}
                isLoading={busy}
              >
                Connect Google Drive
              </Button>
            )}
          </div>
        </Card>

        {/* Account & Exchange Summary Card */}
        <Card className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground tracking-tight">
                  Trading Account Overview
                </h2>
                <p className="text-xs text-muted-foreground">
                  Bybit API status and local journal workspace summary.
                </p>
              </div>
            </div>
            <Badge variant={bybit.connected ? 'profit' : 'neutral'}>
              {bybit.checking ? 'Checking...' : bybit.connected ? 'Bybit Connected' : 'Bybit Offline'}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-border bg-surface-low p-3">
              <div className="text-[11px] font-semibold text-muted-foreground">Equity</div>
              <div className="text-sm font-mono font-semibold text-foreground tabular-nums mt-0.5">
                {bybit.balance?.totalEquity ? formatCurrency(bybit.balance.totalEquity) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-low p-3">
              <div className="text-[11px] font-semibold text-muted-foreground">Logged Trades</div>
              <div className="text-sm font-mono font-semibold text-foreground tabular-nums mt-0.5">
                {tradesCount}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-low p-3">
              <div className="text-[11px] font-semibold text-muted-foreground">Strategies</div>
              <div className="text-sm font-mono font-semibold text-foreground tabular-nums mt-0.5">
                {patternsCount}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>OAuth tokens are stored locally on your backend server.</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
