import React, { useState, useEffect, useCallback, useRef } from 'react';
import { HardDrive, Link2, Unlink, ShieldCheck, Activity, CloudUpload, FileSpreadsheet } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { driveService } from '@/services/driveService';
import { bybitService } from '@/services/bybitService';
import { formatUsdt } from '@/utils/formatters';
import { useToast } from '@/context/ToastContext';

export function ProfileView({
  driveStatus: initialDriveStatus,
  onDriveStatusChange,
  tradesCount = 0,
  patternsCount = 0,
  onArchiveUpdated,
}) {
  const toast = useToast();
  const [drive, setDrive] = useState(
    initialDriveStatus || { connected: false, checking: true, folderId: null }
  );
  const [bybit, setBybit] = useState({ connected: false, checking: true, environment: 'live', balance: null });
  const [busy, setBusy] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);
  const bybitPollInFlightRef = useRef(false);

  const refreshStatus = useCallback(async () => {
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
      toast.error(err.message || 'Failed to load integration status.');
      setDrive((prev) => ({ ...prev, checking: false }));
      setBybit((prev) => ({ ...prev, checking: false }));
    }
  }, [onDriveStatusChange, toast]);

  useEffect(() => {
    refreshStatus();

    const syncBybitBalance = async () => {
      if (bybitPollInFlightRef.current || document.visibilityState !== 'visible') return;
      bybitPollInFlightRef.current = true;
      try {
        const bybitRes = await bybitService.getStatus();
        setBybit({
          connected: Boolean(bybitRes?.connected),
          checking: false,
          environment: bybitRes?.environment || 'demo',
          balance: bybitRes?.balance || null,
        });
      } catch {
        // Silent background poll; keep last known balance
      } finally {
        bybitPollInFlightRef.current = false;
      }
    };

    const intervalId = setInterval(syncBybitBalance, 3000);
    document.addEventListener('visibilitychange', syncBybitBalance);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', syncBybitBalance);
    };
  }, [refreshStatus]);

  const handleConnectDrive = async () => {
    setBusy(true);
    try {
      const authUrl = await driveService.getAuthUrl();
      if (!authUrl) throw new Error('Unable to retrieve Google Drive authorization URL.');
      window.location.href = authUrl;
    } catch (err) {
      toast.error(err.message || 'Failed to start Google Drive connection.');
      setBusy(false);
    }
  };

  const handleDisconnectDrive = async () => {
    setBusy(true);
    try {
      const ok = await driveService.disconnect();
      if (!ok) throw new Error('Failed to disconnect Google Drive.');
      const nextDrive = { connected: false, checking: false, folderId: drive.folderId };
      setDrive(nextDrive);
      onDriveStatusChange?.(nextDrive);
      toast.info('Google Drive disconnected.');
    } catch (err) {
      toast.error(err.message || 'Failed to disconnect Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  const handleDriveBackup = async () => {
    setBackingUp(true);
    try {
      const res = await bybitService.backupToGoogleDrive();
      toast.success(
        `Backup uploaded: ${res.data?.fileName || 'Trading_Journal_Backup.csv'} (${res.data?.totalTradesArchived || 0} trades).`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to backup archive to Google Drive.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleImportCsv = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const res = await bybitService.importCsv(text);
      toast.success(
        `Imported ${res.data.importedCount} trades (${res.data.duplicatesSkipped} duplicates skipped).`
      );
      onArchiveUpdated?.();
    } catch (err) {
      toast.error(err.message || 'Failed to import Bybit CSV.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      <section>
        <h1 className="text-[28px] md:text-[36px] leading-[34px] md:leading-[42px] font-bold tracking-[-0.025em] text-foreground">
          Profile &amp; Integrations
        </h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground mt-1">
          Manage your Google Drive chart storage connection and account status.
        </p>
      </section>

      {drive.checking && bybit.checking ? (
        <CardGridSkeleton cols={2} count={2} cardHeight="h-52" />
      ) : (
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
                  variant="secondary"
                  size="sm"
                  icon={CloudUpload}
                  onClick={handleDriveBackup}
                  isLoading={backingUp}
                >
                  {backingUp ? 'Uploading...' : 'Backup to Google Drive'}
                </Button>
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
                {bybit.balance?.totalEquityUsdt != null || bybit.balance?.totalEquity != null
                  ? formatUsdt(bybit.balance.totalEquityUsdt ?? bybit.balance.totalEquity)
                  : '—'}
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>OAuth tokens are stored securely on your backend.</span>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportCsv}
              accept=".csv,text/csv"
              className="hidden"
            />
            <Button
              variant="secondary"
              size="sm"
              icon={FileSpreadsheet}
              onClick={() => fileInputRef.current?.click()}
              isLoading={importing}
              title="Import official Bybit trade history CSV to backfill trades older than 180 days"
            >
              {importing ? 'Importing...' : 'Import Bybit CSV (>6 Mo)'}
            </Button>
          </div>
        </Card>
      </div>
      )}
    </div>
  );
}
