import React, { useState, useEffect } from 'react';
import { bybitService } from '@/services/bybitService';
import { formatCurrency } from '@/utils/formatters';
import { KpiStripSkeleton } from '@/components/ui/Skeleton';
import {
  CheckCircle2,
  Wallet,
  Archive,
  Percent,
} from 'lucide-react';

export function PermanentArchiveCard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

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

  const totalPnL = stats?.totalPnL || 0;
  const isProfitable = totalPnL >= 0;

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] md:text-[40px] leading-[34px] md:leading-[46px] font-bold tracking-[-0.025em] text-foreground">
            Performance Analytics
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground tabular-nums">
            {loading ? 'Loading archived trades...' : `${stats?.totalTrades ?? 0} archived trades · ${stats?.winRate ?? 0}% win rate · 2x Safe ($0 Cost) redundancy`}
          </p>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      {loading ? (
        <KpiStripSkeleton count={4} />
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
