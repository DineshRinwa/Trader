import React, { useMemo } from 'react';
import { formatCurrency } from '@/utils/formatters';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { KpiStripSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import {
  ArrowUpDown,
  Wallet,
  Archive,
  Percent,
} from 'lucide-react';

export function PermanentArchiveCard({ trades = [], isLoading = false, headerExtra = null }) {
  const { stats, metrics, extremes } = useMemo(() => {
    const computed = calculatePerformanceMetrics(trades);
    let bestWin = 0;
    let maxLoss = 0;
    for (const t of trades) {
      const pnl = Number(t.netPnL) || 0;
      if (pnl > bestWin) bestWin = pnl;
      if (pnl < maxLoss) maxLoss = pnl;
    }
    return {
      metrics: computed,
      extremes: { bestWin, maxLoss },
      stats: {
        totalTrades: computed.totalTrades,
        wins: computed.winningTrades,
        losses: computed.losingTrades,
        winRate: Number(computed.winRate.toFixed(1)),
        totalPnL: computed.netPnL,
      },
    };
  }, [trades]);

  const totalPnL = stats.totalPnL || 0;
  const isProfitable = totalPnL >= 0;

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] md:text-[40px] leading-[34px] md:leading-[46px] font-bold tracking-[-0.025em] text-foreground">
            Performance Analytics
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground tabular-nums">
            {isLoading ? 'Loading trades...' : `${stats.totalTrades} trades · ${stats.winRate}% win rate`}
          </p>
        </div>

        {headerExtra && (
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            {headerExtra}
          </div>
        )}
      </section>

      {/* 4-Column KPI Strip */}
      {isLoading ? (
        <KpiStripSkeleton count={4} />
      ) : (
        <section aria-label="Lifetime performance metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {/* 1. Focal Obsidian Card: Lifetime Net P&L */}
          <article className="h-full rounded-xl bg-[#18181B] dark:bg-[#2C2C31] border border-[#18181B] dark:border-border p-6 flex flex-col justify-between gap-4 shadow-card">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-medium text-[#A1A1AA]">Lifetime Net P&amp;L</h2>
                <p className={`text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight tabular-nums mt-1 ${isProfitable ? 'text-profit' : 'text-loss'}`}>
                  <AnimatedNumber value={totalPnL} formatter={formatCurrency} duration={550} />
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
                  <AnimatedNumber value={stats?.totalTrades ?? 0} formatter={(v) => Math.round(v)} duration={550} />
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
                  <AnimatedNumber value={stats?.winRate ?? 0} formatter={(v) => `${Number(v).toFixed(1)}%`} duration={550} />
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

          {/* 4. Best Win / Max Loss */}
          <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
            <header className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xs font-medium text-muted-foreground">Max Win / Max Loss</h2>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-1.5">
                  <span className="text-xl sm:text-[22px] font-semibold leading-tight tracking-tight text-profit-text tabular-nums">
                    {extremes.bestWin > 0 ? <AnimatedNumber value={extremes.bestWin} formatter={formatCurrency} duration={550} /> : '—'}
                  </span>
                  <span className="text-xs text-muted-foreground">/</span>
                  <span className="text-xl sm:text-[22px] font-semibold leading-tight tracking-tight text-loss-text tabular-nums">
                    {extremes.maxLoss < 0 ? <AnimatedNumber value={extremes.maxLoss} formatter={formatCurrency} duration={550} /> : '—'}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
                <ArrowUpDown className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            </header>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <span className="text-[13px] text-muted-foreground">Avg Win / Loss</span>
              <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground tabular-nums">
                {metrics
                  ? `${formatCurrency(metrics.averageWin)} / ${formatCurrency(-Math.abs(metrics.averageLoss))}`
                  : '—'}
              </span>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
