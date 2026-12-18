import React, { useState, useEffect, useRef } from 'react';
import { bybitService } from '@/services/bybitService';
import { formatCurrency } from '@/utils/formatters';
import { Button } from '@/components/ui/Button';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  CloudUpload,
  FileSpreadsheet,
  CheckCircle2,
  Wallet,
  Archive,
  Percent,
} from 'lucide-react';

export function PermanentArchiveCard({ onArchiveUpdated }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [importing, setImporting] = useState(false);
  const [lookbackDays, setLookbackDays] = useState(90);
  const [statusMsg, setStatusMsg] = useState(null);
  const fileInputRef = useRef(null);

  const fetchStats = async () => {
    try {
      const res = await bybitService.getAllArchived();
      if (res && res.summary) {
        setStats(res.summary);
      }
    } catch (err) {
      console.warn('[PermanentArchiveCard] Failed to load archive summary:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleSync = async () => {
    try {
      setSyncing(true);
      setStatusMsg(null);
      const res = await bybitService.syncArchive(lookbackDays);
      setStatusMsg({
        type: 'success',
        text: `Sync complete! Synced ${res.data.fetchedCount} trades (${res.data.newArchivedCount} new trades permanently archived).`,
      });
      await fetchStats();
      if (onArchiveUpdated) onArchiveUpdated();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Failed to sync trades with Bybit API.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDriveBackup = async () => {
    try {
      setBackingUp(true);
      setStatusMsg(null);
      const res = await bybitService.backupToGoogleDrive();
      setStatusMsg({
        type: 'success',
        text: `Backup uploaded to Google Drive! File: ${res.data?.fileName || 'Trading_Journal_Backup.csv'} (${res.data?.totalTradesArchived || 0} trades).`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Failed to backup archive to Google Drive.',
      });
    } finally {
      setBackingUp(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setImporting(true);
      setStatusMsg(null);
      const text = await file.text();
      const res = await bybitService.importCsv(text);
      setStatusMsg({
        type: 'success',
        text: `Historical CSV imported! Added ${res.data.importedCount} trades (${res.data.duplicatesSkipped} duplicates skipped). Total lifetime trades: ${res.data.totalArchived}.`,
      });
      await fetchStats();
      if (onArchiveUpdated) onArchiveUpdated();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Failed to parse and import historical CSV.',
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const totalPnL = stats?.totalPnL || 0;
  const isProfitable = totalPnL >= 0;

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header & Actions Row */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] md:text-[40px] leading-[34px] md:leading-[46px] font-bold tracking-[-0.025em] text-foreground">
            Performance Analytics
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground tabular-nums">
            {loading ? 'Loading archived trades...' : `${stats?.totalTrades ?? 0} archived trades · ${stats?.winRate ?? 0}% win rate · 2x Safe ($0 Cost) redundancy`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            icon={CloudUpload}
            onClick={handleDriveBackup}
            isLoading={backingUp}
          >
            {backingUp ? 'Uploading...' : 'Backup to Google Drive'}
          </Button>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".csv,text/csv"
            className="hidden"
          />
          <Button
            variant="secondary"
            size="md"
            icon={FileSpreadsheet}
            onClick={() => fileInputRef.current?.click()}
            isLoading={importing}
            title="Import official Bybit trade history CSV to backfill trades older than 180 days"
          >
            {importing ? 'Importing...' : 'Import Bybit CSV (>6 Mo)'}
          </Button>
        </div>
      </section>

      {/* Status / Feedback Banner */}
      {statusMsg && (
        <AlertBanner
          type={statusMsg.type === 'success' ? 'success' : 'error'}
          message={statusMsg.text}
          onDismiss={() => setStatusMsg(null)}
        />
      )}

      {/* 4-Column KPI Strip */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl bg-card border border-border p-6 space-y-4 shadow-card">
              <div className="flex justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-9 rounded-full" />
              </div>
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-4 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <section aria-label="Lifetime performance metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {/* 1. Focal Obsidian Card: Lifetime Net P&L */}
          <article className="h-full rounded-xl bg-[#18181B] dark:bg-[#2C2C31] border border-[#18181B] dark:border-border p-6 flex flex-col justify-between gap-4 shadow-card">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-medium text-[#A1A1AA]">Lifetime Net P&amp;L</h2>
                <p className={`text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight tabular-nums mt-1 ${isProfitable ? 'text-profit' : 'text-loss'}`}>
                  {formatCurrency(totalPnL)}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#222226] text-white shrink-0">
                <Wallet className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </header>
            <div className="flex items-center justify-between pt-3 border-t border-[#27272A]">
              <span className="text-[13px] text-[#A1A1AA]">All archived trades</span>
              <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#222226] text-white tabular-nums">
                {stats ? `${stats.wins}W · ${stats.losses}L` : '0W · 0L'}
              </span>
            </div>
          </article>

          {/* 2. Archived Trades */}
          <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-medium text-muted-foreground">Archived Trades</h2>
                <p className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1">
                  {stats?.totalTrades ?? 0}
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
                <Archive className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </header>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <span className="text-[13px] text-muted-foreground">Lifetime captured</span>
              <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground">
                Bybit Sync
              </span>
            </div>
          </article>

          {/* 3. Win Rate */}
          <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-medium text-muted-foreground">Win Rate</h2>
                <p className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1">
                  {stats?.winRate ?? 0}%
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
                <Percent className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </header>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <span className="text-[13px] text-muted-foreground">
                {stats ? `${stats.wins}W / ${stats.losses}L` : '0W / 0L'}
              </span>
              <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground tabular-nums">
                {stats?.totalTrades ?? 0} Trades
              </span>
            </div>
          </article>

          {/* 4. Data Redundancy */}
          <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-medium text-muted-foreground">Data Redundancy</h2>
                <p className="text-[22px] font-semibold leading-tight tracking-tight text-profit-text mt-1.5">
                  2x Safe ($0 Cost)
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-profit-surface text-on-profit-surface shrink-0">
                <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </header>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <span className="text-[13px] text-muted-foreground">Disk + Google Drive</span>
              <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-profit-surface text-on-profit-surface">
                Synced
              </span>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
