import React, { useMemo } from 'react';
import { formatCurrency } from '@/utils/formatters';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { KpiStripSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { ArrowUpDown, Wallet, Archive } from 'lucide-react';
import {
  FocalNetPnlCard,
  WinRateGaugeCard,
  KpiCardShell,
  KpiIconBadge,
  KpiCardFooter,
  SplitBarSection,
} from '@/components/ui/KpiCards';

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

  const longCount = metrics.longTrades || 0;
  const shortCount = metrics.shortTrades || 0;
  const dirTotal = longCount + shortCount;
  const longPct = dirTotal > 0 ? Math.round((longCount / dirTotal) * 100) : 50;
  const shortPct = dirTotal > 0 ? 100 - longPct : 50;

  const bestAbs = Math.max(0, extremes.bestWin);
  const lossAbs = Math.abs(Math.min(0, extremes.maxLoss));
  const extTotal = bestAbs + lossAbs;
  const bestPct = extTotal > 0 ? (bestAbs / extTotal) * 100 : 50;

  return (
    <div className="space-y-6 font-sans">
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
          <div className="grid grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2 w-full lg:w-auto">
            {headerExtra}
          </div>
        )}
      </section>

      {isLoading ? (
        <KpiStripSkeleton count={4} />
      ) : (
        <section aria-label="Lifetime performance metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 items-stretch">
          <FocalNetPnlCard
            title="Lifetime Net P&L"
            netPnL={stats.totalPnL}
            wins={stats.wins}
            losses={stats.losses}
            totalTrades={stats.totalTrades}
            winRate={stats.winRate}
            recentBars={metrics.recentBars}
            icon={Wallet}
          />

          <WinRateGaugeCard
            winRate={stats.winRate}
            wins={stats.wins}
            losses={stats.losses}
            totalTrades={stats.totalTrades}
          />

          <KpiCardShell>
            <header className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <h2 className="text-[12px] leading-[16px] font-medium text-[#5C5C58] dark:text-[#A1A1AA]">
                  Archived Trades
                </h2>
                <p className="text-[22px] sm:text-[32px] leading-[28px] sm:leading-[38px] font-semibold tracking-[-0.02em] text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums mt-1">
                  <AnimatedNumber value={stats.totalTrades} formatter={(v) => Math.round(v)} duration={550} />
                </p>
              </div>
              <KpiIconBadge icon={Archive} />
            </header>

            <SplitBarSection
              leftLabel={`${longCount} Long`}
              rightLabel={`${shortCount} Short`}
              leftClassName="text-[#047857] dark:text-profit"
              rightClassName="text-[#5C5C58] dark:text-[#A1A1AA]"
              leftPct={longPct}
              leftBarClass="bg-profit"
              rightBarClass="bg-[#0A0A0A]/70 dark:bg-[#F4F4F5]/70"
              caption={dirTotal > 0 ? `${longPct}% / ${shortPct}% directional split` : 'Lifetime archived'}
            />

            <KpiCardFooter label="Lifetime captured" badge="Bybit Sync" />
          </KpiCardShell>

          <KpiCardShell className="col-span-2 lg:col-span-1">
            <header className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <h2 className="text-[12px] leading-[16px] font-medium text-[#5C5C58] dark:text-[#A1A1AA]">
                  Max Win / Max Loss
                </h2>
                <div className="flex items-baseline gap-1.5 flex-wrap mt-1">
                  <span className="text-[18px] sm:text-[22px] leading-[24px] sm:leading-[28px] font-semibold tracking-[-0.015em] text-[#047857] dark:text-profit tabular-nums">
                    {extremes.bestWin > 0 ? <AnimatedNumber value={extremes.bestWin} formatter={formatCurrency} duration={550} /> : '—'}
                  </span>
                  <span className="text-[13px] text-[#5C5C58] dark:text-[#A1A1AA]">/</span>
                  <span className="text-[18px] sm:text-[22px] leading-[24px] sm:leading-[28px] font-semibold tracking-[-0.015em] text-[#B91C1C] dark:text-loss tabular-nums">
                    {extremes.maxLoss < 0 ? <AnimatedNumber value={extremes.maxLoss} formatter={formatCurrency} duration={550} /> : '—'}
                  </span>
                </div>
              </div>
              <KpiIconBadge icon={ArrowUpDown} />
            </header>

            <SplitBarSection
              leftLabel={extremes.bestWin > 0 ? formatCurrency(extremes.bestWin) : '—'}
              rightLabel={extremes.maxLoss < 0 ? formatCurrency(extremes.maxLoss) : '—'}
              leftPct={bestPct}
              leftBarClass="bg-profit"
              rightBarClass="bg-loss/80"
              caption={
                metrics.profitFactor && metrics.profitFactor !== Infinity
                  ? `${metrics.profitFactor.toFixed(2)} profit factor`
                  : 'Best trade vs worst loss'
              }
            />

            <KpiCardFooter
              label="Avg Win / Loss"
              badge={
                metrics
                  ? `${formatCurrency(metrics.averageWin)} / ${formatCurrency(-Math.abs(metrics.averageLoss))}`
                  : '—'
              }
            />
          </KpiCardShell>
        </section>
      )}
    </div>
  );
}
