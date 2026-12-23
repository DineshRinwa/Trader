import React, { useState, useEffect, useCallback, useRef } from 'react';
import { HardDrive, Link2, Unlink, ShieldCheck, CloudUpload, FileSpreadsheet, KeyRound, Eye, EyeOff } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Dropdown } from '@/components/ui/Dropdown';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { driveService } from '@/services/driveService';
import { bybitService } from '@/services/bybitService';
import { formatUsdt } from '@/utils/formatters';
import { useToast } from '@/context/ToastContext';
import { AccessPassCard } from './AccessPassCard';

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
  const [bybit, setBybit] = useState({ connected: false, checking: true, environment: 'live', balance: null, maskedKey: null });
  const [busy, setBusy] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [importing, setImporting] = useState(false);
  const [bybitModalOpen, setBybitModalOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiSecretInput, setApiSecretInput] = useState('');
  const [envInput, setEnvInput] = useState('demo');
  const [showApiSecret, setShowApiSecret] = useState(false);
  const [savingBybit, setSavingBybit] = useState(false);
  const fileInputRef = useRef(null);
  const bybitPollInFlightRef = useRef(false);

  const BYBIT_ENV_OPTIONS = [
    { value: 'demo', label: 'Demo Trading' },
    { value: 'testnet', label: 'Testnet' },
    { value: 'mainnet', label: 'Live / Mainnet' },
  ];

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
        maskedKey: bybitRes?.maskedKey || null,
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
          maskedKey: bybitRes?.maskedKey || null,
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

  const openBybitModal = () => {
    setEnvInput(bybit.environment || 'demo');
    setApiKeyInput('');
    setApiSecretInput('');
    setShowApiSecret(false);
    setBybitModalOpen(true);
  };

  const handleSaveBybitKeys = async (e) => {
    e.preventDefault();
    if (!apiKeyInput.trim() || !apiSecretInput.trim()) {
      toast.warning('Enter both your Bybit API Key and API Secret.');
      return;
    }
    setSavingBybit(true);
    try {
      const res = await bybitService.connect({
        apiKey: apiKeyInput.trim(),
        apiSecret: apiSecretInput.trim(),
        environment: envInput,
      });
      toast.success(res.message || 'Bybit API keys verified and saved.');
      setBybitModalOpen(false);
      setApiKeyInput('');
      setApiSecretInput('');
      await refreshStatus();
      onArchiveUpdated?.();
    } catch (err) {
      toast.error(err.message || 'Failed to verify Bybit API credentials.');
    } finally {
      setSavingBybit(false);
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Google Drive Connection Card */}
        <Card className="rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="space-y-4 sm:space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
                  <HardDrive className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-foreground tracking-tight">
                    Google Drive Storage
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Stores Trade Journal, Day Notes, and Macro chart screenshots privately.
                  </p>
                </div>
              </div>
              <Badge variant={drive.connected ? 'profit' : 'loss'} className="shrink-0 whitespace-nowrap">
                {drive.checking ? 'Checking...' : drive.connected ? 'Connected' : 'Not Connected'}
              </Badge>
            </div>

            <div className="rounded-xl border border-border bg-surface-low divide-y divide-border text-xs">
              <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2">
                <span className="text-muted-foreground shrink-0">Sync Status</span>
                <span className="font-medium text-foreground">
                  {drive.connected ? 'Active — ready to upload & stream charts' : 'Authorization required'}
                </span>
              </div>
              {drive.folderId && (
                <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2">
                  <span className="text-muted-foreground shrink-0">Root Folder ID</span>
                  <span className="font-mono text-foreground truncate max-w-full sm:max-w-[240px]" title={drive.folderId}>
                    {drive.folderId}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
            {drive.connected ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={CloudUpload}
                  onClick={handleDriveBackup}
                  isLoading={backingUp}
                  className="col-span-2 sm:col-span-1 w-full sm:w-auto"
                >
                  {backingUp ? 'Uploading...' : 'Backup to Google Drive'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Link2}
                  onClick={handleConnectDrive}
                  isLoading={busy}
                  className="w-full sm:w-auto"
                >
                  Reconnect Drive
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={Unlink}
                  onClick={handleDisconnectDrive}
                  isLoading={busy}
                  className="w-full sm:w-auto"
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
                className="col-span-2 sm:col-span-1 w-full sm:w-auto"
              >
                Connect Google Drive
              </Button>
            )}
          </div>
        </Card>

        {/* Account & Exchange Summary Card */}
        <Card className="rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="space-y-4 sm:space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-foreground tracking-tight">
                    Trading Account Overview
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Bybit API status and local journal workspace summary.
                  </p>
                </div>
              </div>
              <Badge variant={bybit.connected ? 'profit' : 'neutral'} className="shrink-0 whitespace-nowrap">
                {bybit.checking ? 'Checking...' : bybit.connected ? 'Bybit Connected' : 'Bybit Offline'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-border bg-surface-low p-3">
                <div className="text-[11px] font-semibold text-muted-foreground">Equity</div>
                <div className="text-base sm:text-sm font-mono font-semibold text-foreground tabular-nums mt-0.5 truncate">
                  {bybit.balance?.totalEquityUsdt != null || bybit.balance?.totalEquity != null
                    ? formatUsdt(bybit.balance.totalEquityUsdt ?? bybit.balance.totalEquity)
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface-low p-3">
                <div className="text-[11px] font-semibold text-muted-foreground">Logged Trades</div>
                <div className="text-base sm:text-sm font-mono font-semibold text-foreground tabular-nums mt-0.5">
                  {tradesCount}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface-low p-3">
                <div className="text-[11px] font-semibold text-muted-foreground">Strategies</div>
                <div className="text-base sm:text-sm font-mono font-semibold text-foreground tabular-nums mt-0.5">
                  {patternsCount}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
              <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-mono truncate">
                {bybit.maskedKey ? `Active Key: ${bybit.maskedKey}` : 'No Bybit API key configured.'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                icon={KeyRound}
                onClick={openBybitModal}
                className="w-full sm:w-auto"
              >
                {bybit.connected ? 'Update API Key' : 'Connect Bybit'}
              </Button>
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
                className="w-full sm:w-auto"
              >
                {importing ? 'Importing...' : 'Import CSV'}
              </Button>
            </div>
          </div>
        </Card>
      </div>
      )}

      <AccessPassCard />

      {bybitModalOpen && (
        <Modal
          isOpen={bybitModalOpen}
          onClose={() => !savingBybit && setBybitModalOpen(false)}
          title="Bybit API Key Setup"
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveBybitKeys} className="space-y-4 font-sans">
            <Dropdown
              fieldLabel="Environment"
              value={envInput}
              onChange={setEnvInput}
              options={BYBIT_ENV_OPTIONS}
            />

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-foreground">API Key</label>
              <input
                type="text"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Paste your Bybit API key..."
                autoComplete="off"
                className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-foreground">API Secret</label>
              <div className="relative flex items-center">
                <input
                  type={showApiSecret ? 'text' : 'password'}
                  value={apiSecretInput}
                  onChange={(e) => setApiSecretInput(e.target.value)}
                  placeholder="Paste your Bybit API secret..."
                  autoComplete="off"
                  className="w-full h-10 pl-3 pr-10 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => setShowApiSecret((prev) => !prev)}
                  className="absolute right-2 w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  aria-label={showApiSecret ? 'Hide API secret' : 'Show API secret'}
                >
                  {showApiSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Credentials are verified live against Bybit before saving. Use a Read-Only API key with Contract / Unified Trading permissions.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={savingBybit}
                onClick={() => setBybitModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={savingBybit}>
                {savingBybit ? 'Verifying...' : 'Verify & Save'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
