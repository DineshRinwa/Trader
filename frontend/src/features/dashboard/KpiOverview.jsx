import React from 'react';
import { formatCurrency, formatPercent, formatNumber, formatRMultiple } from '@/utils/formatters';
import { DollarSign, Percent, BarChart2, ShieldCheck, Scale } from 'lucide-react';
import { cn } from '@/utils/cn';
import { KpiStripSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';

export function KpiOverview({ metrics, isLoading = false, selectedPeriod = 'ALL' }) {
  if (isLoading) {
    return <KpiStripSkeleton count={5} />;
  }

  const {
    netPnL = 0,
    winRate = 0,
    totalTrades = 0,
    winningTrades = 0,
    losingTrades = 0,
    profitFactor = null,
    averageR = null,
    oneRBaseline = null,
  } = metrics || {};

  const isProfitable = netPnL > 0;
  const isLosing = netPnL < 0;

  return (
    <section aria-label="Key trading metrics" className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 items-stretch font-sans animate-fade-in">
      {/* 1. Focal Obsidian Card: Net P&L (Talmo Lead Card Pattern) */}
      <article className="col-span-2 lg:col-span-1 h-full rounded-xl bg-[#18181B] dark:bg-[#2C2C31] border border-[#18181B] dark:border-border p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-card">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-medium text-[#A1A1AA]">Net P&amp;L</h2>
            <p
              className={cn(
                'text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight tabular-nums mt-1',
                isProfitable ? 'text-profit' : isLosing ? 'text-loss' : 'text-white'
              )}
            >
              <AnimatedNumber value={netPnL} formatter={formatCurrency} duration={550} />
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#222226] text-white shrink-0">
            <DollarSign className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between pt-3 border-t border-[#27272A]">
          <span className="text-[13px] text-[#A1A1AA]">
            {isProfitable ? 'Profitable' : isLosing ? 'Net Loss' : 'Breakeven'}
          </span>
          <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#222226] text-white tabular-nums">
            {winningTrades}W · {losingTrades}L
          </span>
        </div>
      </article>

      {/* 2. Win Rate */}
      <article className="h-full rounded-xl bg-card border border-border p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-card min-w-0">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-medium text-muted-foreground whitespace-nowrap">Win Rate</h2>
            <p className="text-[22px] sm:text-[28px] xl:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1 whitespace-nowrap">
              <AnimatedNumber value={winRate} formatter={formatPercent} duration={550} />
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <Percent className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between gap-1.5 pt-2.5 sm:pt-3 border-t border-border">
          <span className="text-[11px] sm:text-[13px] text-muted-foreground whitespace-nowrap truncate">Profit rate</span>
          <span className="font-mono text-[10px] sm:text-[11px] font-medium px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-muted text-foreground tabular-nums whitespace-nowrap shrink-0">
            {totalTrades} Trades
          </span>
        </div>
      </article>

      {/* 3. Profit Factor */}
      <article className="h-full rounded-xl bg-card border border-border p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-card min-w-0">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-medium text-muted-foreground whitespace-nowrap">Profit Factor</h2>
            <p className="text-[22px] sm:text-[28px] xl:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1 whitespace-nowrap">
              {profitFactor === Infinity
                ? '∞'
                : profitFactor
                ? <AnimatedNumber value={profitFactor} formatter={formatNumber} duration={550} />
                : '—'}
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <Scale className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between gap-1.5 pt-2.5 sm:pt-3 border-t border-border">
          <span className="text-[11px] sm:text-[13px] text-muted-foreground whitespace-nowrap truncate">Win ÷ loss</span>
          <span className="font-mono text-[10px] sm:text-[11px] font-medium px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-muted text-foreground whitespace-nowrap shrink-0">
            Gross Edge
          </span>
        </div>
      </article>

      {/* 4. Average R */}
      <article className="h-full rounded-xl bg-card border border-border p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-card min-w-0">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-medium text-muted-foreground whitespace-nowrap">Average R</h2>
            <p
              className={cn(
                'text-[22px] sm:text-[28px] xl:text-[32px] font-semibold leading-tight tracking-tight tabular-nums mt-1 whitespace-nowrap',
                averageR > 0 ? 'text-profit-text' : averageR < 0 ? 'text-loss-text' : 'text-foreground'
              )}
            >
              {averageR !== null && averageR !== undefined
                ? <AnimatedNumber value={averageR} formatter={formatRMultiple} duration={550} />
                : '—'}
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <ShieldCheck className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between gap-1.5 pt-2.5 sm:pt-3 border-t border-border">
          <span className="text-[11px] sm:text-[13px] text-muted-foreground whitespace-nowrap truncate">Expectancy</span>
          <span className="font-mono text-[10px] sm:text-[11px] font-medium px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-muted text-foreground tabular-nums whitespace-nowrap shrink-0">
            {oneRBaseline ? `1R: $${Math.round(oneRBaseline)}` : 'No SL'}
          </span>
        </div>
      </article>

      {/* 5. Total Trades */}
      <article className="h-full rounded-xl bg-card border border-border p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 shadow-card min-w-0">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-medium text-muted-foreground whitespace-nowrap">Total Trades</h2>
            <p className="text-[22px] sm:text-[28px] xl:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1 whitespace-nowrap">
              <AnimatedNumber value={totalTrades} formatter={(v) => Math.round(v)} duration={550} />
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <BarChart2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between gap-1.5 pt-2.5 sm:pt-3 border-t border-border">
          <span className="text-[11px] sm:text-[13px] text-muted-foreground whitespace-nowrap truncate">Closed</span>
          <span className="font-mono text-[10px] sm:text-[11px] font-medium px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-muted text-foreground whitespace-nowrap shrink-0">
            {selectedPeriod === 'ALL' ? 'All Time' : selectedPeriod}
          </span>
        </div>
      </article>
    </section>
  );
}
