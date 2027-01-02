import React from 'react';
import { formatNumber, formatRMultiple } from '@/utils/formatters';
import { DollarSign, BarChart2, ShieldCheck, Scale } from 'lucide-react';
import { cn } from '@/utils/cn';
import { KpiStripSkeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import {
  FocalNetPnlCard,
  WinRateGaugeCard,
  KpiCardShell,
  KpiIconBadge,
  KpiCardFooter,
  SplitBarSection,
} from '@/components/ui/KpiCards';

const R_BUCKET_LABELS = ['-2R', '-1R', '0', '+1R', '+2R'];

function formatCompactUsd(val, sign = '') {
  const abs = Math.abs(Number(val) || 0);
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
  return `${sign}$${abs.toFixed(0)}`;
}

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
    grossProfit = 0,
    grossLoss = 0,
    longTrades = 0,
    shortTrades = 0,
    recentBars = [],
    rBuckets = [0, 0, 0, 0, 0],
  } = metrics || {};

  const grossTotal = grossProfit + grossLoss;
  const grossProfitPct = grossTotal > 0 ? (grossProfit / grossTotal) * 100 : 50;
  const maxBucket = Math.max(1, ...rBuckets);
  const directionalTotal = longTrades + shortTrades;
  const longPct = directionalTotal > 0 ? Math.round((longTrades / directionalTotal) * 100) : 50;
  const biasLabel =
    directionalTotal === 0
      ? 'No directional data'
      : longPct >= 50
      ? `${longPct}% long bias`
      : `${100 - longPct}% short bias`;

  return (
    <section
      aria-label="Key trading metrics"
      className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4 items-stretch font-sans animate-fade-in"
    >
      <FocalNetPnlCard
        title="Net P&L"
        netPnL={netPnL}
        wins={winningTrades}
        losses={losingTrades}
        totalTrades={totalTrades}
        winRate={winRate}
        recentBars={recentBars}
        icon={DollarSign}
      />

      <WinRateGaugeCard
        winRate={winRate}
        wins={winningTrades}
        losses={losingTrades}
        totalTrades={totalTrades}
      />

      <KpiCardShell>
        <header className="flex items-start justify-between gap-1.5">
          <div className="min-w-0">
            <h2 className="text-[12px] leading-[16px] font-medium text-[#5C5C58] dark:text-[#A1A1AA]">
              Profit Factor
            </h2>
            <p className="text-[22px] sm:text-[32px] leading-[28px] sm:leading-[38px] font-semibold tracking-[-0.02em] text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums mt-1">
              {profitFactor === Infinity
                ? '∞'
                : profitFactor
                ? <AnimatedNumber value={profitFactor} formatter={formatNumber} duration={550} />
                : '—'}
            </p>
          </div>
          <KpiIconBadge icon={Scale} />
        </header>

        <SplitBarSection
          leftLabel={formatCompactUsd(grossProfit, '+')}
          rightLabel={formatCompactUsd(grossLoss, '-')}
          leftPct={grossProfitPct}
          caption={
            profitFactor && profitFactor !== Infinity
              ? `${profitFactor.toFixed(2)}x gross ratio`
              : 'Gross profit ÷ loss'
          }
        />

        <KpiCardFooter label="Win ÷ loss" badge="Gross Edge" />
      </KpiCardShell>

      <KpiCardShell>
        <header className="flex items-start justify-between gap-1.5">
          <div className="min-w-0">
            <h2 className="text-[12px] leading-[16px] font-medium text-[#5C5C58] dark:text-[#A1A1AA]">
              Average R
            </h2>
            <p
              className={cn(
                'text-[22px] sm:text-[32px] leading-[28px] sm:leading-[38px] font-semibold tracking-[-0.02em] tabular-nums mt-1',
                averageR > 0
                  ? 'text-[#047857] dark:text-profit'
                  : averageR < 0
                  ? 'text-[#B91C1C] dark:text-loss'
                  : 'text-[#0A0A0A] dark:text-[#F4F4F5]'
              )}
            >
              {averageR !== null && averageR !== undefined
                ? <AnimatedNumber value={averageR} formatter={formatRMultiple} duration={550} />
                : '—'}
            </p>
          </div>
          <KpiIconBadge icon={ShieldCheck} />
        </header>

        <div className="flex flex-col gap-1.5 my-auto">
          <div className="grid grid-cols-5 items-end gap-1.5 h-10 pt-1" aria-hidden="true">
            {rBuckets.map((count, idx) => {
              const heightPct = count > 0 ? Math.max(24, Math.round((count / maxBucket) * 100)) : 20;
              const barCls =
                idx <= 1
                  ? count > 0
                    ? 'bg-loss/70'
                    : 'bg-loss/25'
                  : idx === 2
                  ? 'bg-[#E8E8E4] dark:bg-[#2C2C31]'
                  : count > 0
                  ? 'bg-profit'
                  : 'bg-profit/25';
              return (
                <span
                  key={R_BUCKET_LABELS[idx]}
                  className={cn('w-full rounded-[6px] transition-all duration-300', barCls)}
                  style={{ height: `${heightPct}%` }}
                  title={`${R_BUCKET_LABELS[idx]}: ${count} trade${count === 1 ? '' : 's'}`}
                />
              );
            })}
          </div>
          <div className="grid grid-cols-5 text-center font-mono text-[11px] leading-[15px] text-[#5C5C58] dark:text-[#A1A1AA]">
            {R_BUCKET_LABELS.map((lbl) => (
              <span key={lbl}>{lbl}</span>
            ))}
          </div>
        </div>

        <KpiCardFooter
          label="Expectancy"
          badge={oneRBaseline ? `1R: $${Math.round(oneRBaseline)}` : 'No SL'}
        />
      </KpiCardShell>

      <KpiCardShell>
        <header className="flex items-start justify-between gap-1.5">
          <div className="min-w-0">
            <h2 className="text-[12px] leading-[16px] font-medium text-[#5C5C58] dark:text-[#A1A1AA]">
              Total Trades
            </h2>
            <p className="text-[22px] sm:text-[32px] leading-[28px] sm:leading-[38px] font-semibold tracking-[-0.02em] text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums mt-1">
              <AnimatedNumber value={totalTrades} formatter={(v) => Math.round(v)} duration={550} />
            </p>
          </div>
          <KpiIconBadge icon={BarChart2} />
        </header>

        <SplitBarSection
          leftLabel={`${longTrades} Long`}
          rightLabel={`${shortTrades} Short`}
          leftClassName="text-[#0A0A0A] dark:text-[#F4F4F5]"
          rightClassName="text-[#5C5C58] dark:text-[#A1A1AA]"
          leftPct={directionalTotal > 0 ? longPct : 50}
          leftBarClass="bg-[#0A0A0A] dark:bg-[#F4F4F5]"
          rightBarClass="bg-[#E8E8E4] dark:bg-[#2C2C31]"
          caption={biasLabel}
        />

        <KpiCardFooter label="Closed" badge={selectedPeriod === 'ALL' ? 'All Time' : selectedPeriod} />
      </KpiCardShell>
    </section>
  );
}
