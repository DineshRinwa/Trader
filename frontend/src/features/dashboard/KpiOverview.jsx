import React from 'react';
import { formatCurrency, formatPercent, formatNumber, formatRMultiple } from '@/utils/formatters';
import { DollarSign, Percent, BarChart2, ShieldCheck, Scale } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Skeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';

export function KpiOverview({ metrics, isLoading = false }) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 font-sans" aria-label="Loading KPI metrics">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="p-6 rounded-xl border border-border bg-card shadow-card space-y-4"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-8 w-28" />
              </div>
              <Skeleton className="h-9 w-9 rounded-full" />
            </div>
            <div className="pt-3 border-t border-border flex items-center justify-between">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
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
    <section aria-label="Key trading metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch font-sans">
      {/* 1. Focal Obsidian Card: Net P&L (Talmo Lead Card Pattern) */}
      <article className="h-full rounded-xl bg-[#18181B] dark:bg-[#2C2C31] border border-[#18181B] dark:border-border p-6 flex flex-col justify-between gap-4 shadow-card">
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
            {isProfitable ? 'Profitable' : isLosing ? 'Drawdown' : 'Breakeven'}
          </span>
          <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#222226] text-white tabular-nums">
            {winningTrades}W · {losingTrades}L
          </span>
        </div>
      </article>

      {/* 2. Win Rate */}
      <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-medium text-muted-foreground">Win Rate</h2>
            <p className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1">
              <AnimatedNumber value={winRate} formatter={formatPercent} duration={550} />
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <Percent className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <span className="text-[13px] text-muted-foreground">Execution rate</span>
          <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground tabular-nums">
            {totalTrades} Trades
          </span>
        </div>
      </article>

      {/* 3. Profit Factor */}
      <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-medium text-muted-foreground">Profit Factor</h2>
            <p className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1">
              {profitFactor === Infinity
                ? '∞'
                : profitFactor
                ? <AnimatedNumber value={profitFactor} formatter={formatNumber} duration={550} />
                : '—'}
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <Scale className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <span className="text-[13px] text-muted-foreground">Win ÷ loss</span>
          <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground">
            Gross Edge
          </span>
        </div>
      </article>

      {/* 4. Average R */}
      <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-medium text-muted-foreground">Average R</h2>
            <p
              className={cn(
                'text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight tabular-nums mt-1',
                averageR > 0 ? 'text-profit-text' : averageR < 0 ? 'text-loss-text' : 'text-foreground'
              )}
            >
              {averageR !== null && averageR !== undefined
                ? <AnimatedNumber value={averageR} formatter={formatRMultiple} duration={550} />
                : '—'}
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <span className="text-[13px] text-muted-foreground">Expectancy</span>
          <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground tabular-nums">
            {oneRBaseline ? `1R: $${Math.round(oneRBaseline)}` : '1R Baseline'}
          </span>
        </div>
      </article>

      {/* 5. Total Trades */}
      <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-4 shadow-card sm:col-span-2 lg:col-span-1">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-medium text-muted-foreground">Total Trades</h2>
            <p className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-foreground tabular-nums mt-1">
              <AnimatedNumber value={totalTrades} formatter={(v) => Math.round(v)} duration={550} />
            </p>
          </div>
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
            <BarChart2 className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
        </header>
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <span className="text-[13px] text-muted-foreground">Closed</span>
          <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground">
            Window
          </span>
        </div>
      </article>
    </section>
  );
}
