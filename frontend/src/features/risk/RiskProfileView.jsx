import React, { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { KpiStripSkeleton, ChartCardSkeleton } from '@/components/ui/Skeleton';
import { DailyRiskGuardrailsCard } from './DailyRiskGuardrailsCard';
import { PERIOD_FILTERS, PERIOD_LABELS } from '@/constants/timeframes';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { formatCurrency, formatPercent, formatNumber, formatRMultiple } from '@/utils/formatters';
import { AlertTriangle, Clock, Layers, Shield } from 'lucide-react';

export function RiskProfileView({ patterns = [], trades = [], isLoading = false, readOnly = false }) {
  const [selectedStrategyId, setSelectedStrategyId] = useState('ALL');
  const [selectedPeriod, setSelectedPeriod] = useState('ALL');

  const strategyOptions = useMemo(() => [
    { value: 'ALL', label: 'All Strategies', icon: Layers, badge: `${patterns.length}` },
    ...patterns.map((pat) => ({
      value: pat.id,
      label: pat.name,
      badge: pat.isArchived ? 'Archived' : pat.timeframe || pat.category,
    })),
  ], [patterns]);

  const periodOptions = useMemo(() => [
    { value: 'ALL', label: 'All Time', badge: 'All' },
    ...PERIOD_LABELS.map((item) => ({
      value: item.value,
      label: item.label,
      badge: item.bucket,
    })),
  ], []);

  const periodFilteredTrades = useMemo(() => {
    if (selectedPeriod === 'ALL') return trades;
    const now = new Date();
    const lookbackDays = {
      [PERIOD_FILTERS.DAY]: 1,
      [PERIOD_FILTERS.WEEKLY]: 7,
      [PERIOD_FILTERS.MONTHLY]: 30,
      [PERIOD_FILTERS.QUARTERLY]: 90,
      [PERIOD_FILTERS.SIX_MONTH]: 180,
      [PERIOD_FILTERS.YEAR]: 365,
    }[selectedPeriod];

    if (!lookbackDays) return trades;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - (lookbackDays - 1));
    const yyyy = cutoffDate.getFullYear();
    const mm = String(cutoffDate.getMonth() + 1).padStart(2, '0');
    const dd = String(cutoffDate.getDate()).padStart(2, '0');
    const cutoffKey = `${yyyy}-${mm}-${dd}`;
    return trades.filter((t) => t.dateClosed && t.dateClosed >= cutoffKey);
  }, [trades, selectedPeriod]);

  const visiblePatterns = useMemo(() => {
    if (selectedStrategyId === 'ALL') return patterns;
    return patterns.filter((p) => p.id === selectedStrategyId);
  }, [patterns, selectedStrategyId]);

  // Compute risk profile for each visible pattern
  const patternProfiles = useMemo(() => {
    return visiblePatterns.map((pat) => {
      const patTrades = periodFilteredTrades.filter((t) => t.patternId === pat.id);
      const metrics = calculatePerformanceMetrics(patTrades);
      return {
        pattern: pat,
        metrics,
      };
    });
  }, [visiblePatterns, periodFilteredTrades]);

  return (
    <div className="flex flex-col gap-6 font-sans animate-fade-in">
      {/* Page Header & Filter Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] md:text-[40px] md:leading-[46px] md:tracking-[-0.025em] font-bold text-foreground">
            Pattern Risk Profiles
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground">
            Expectancy, drawdown, streaks &amp; risk management evidence per setup
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <Dropdown
            label="Strategy"
            value={selectedStrategyId}
            onChange={setSelectedStrategyId}
            options={strategyOptions}
            icon={Layers}
            placeholder="All Strategies"
            className="min-w-[195px]"
            listClassName="max-h-[204px]"
          />
          <Dropdown
            label="Period"
            value={selectedPeriod}
            onChange={setSelectedPeriod}
            options={periodOptions}
            icon={Clock}
            placeholder="Select Period"
            className="min-w-[165px]"
          />
        </div>
      </div>

      {!isLoading && (
        <DailyRiskGuardrailsCard
          trades={trades}
          patternProfiles={patternProfiles}
          readOnly={readOnly}
        />
      )}

      {isLoading ? (
        <div className="space-y-6">
          <KpiStripSkeleton count={4} />
          <ChartCardSkeleton />
        </div>
      ) : patterns.length === 0 ? (
        <div className="rounded-xl p-12 text-center flex flex-col items-center justify-center space-y-3 bg-card border border-border shadow-card">
          <div className="w-12 h-12 rounded-full bg-muted border border-border flex items-center justify-center text-foreground">
            <Shield className="w-5 h-5 text-foreground" />
          </div>
          <h3 className="text-[22px] leading-[28px] tracking-[-0.015em] font-semibold text-foreground">
            No Risk Profiles Yet
          </h3>
          <p className="text-[13px] leading-[19px] text-muted-foreground max-w-sm">
            Create a trading strategy in the Setups tab to monitor mathematical expectancy, drawdown, and risk streaks.
          </p>
        </div>
      ) : patternProfiles.length === 0 ? (
        <div className="rounded-xl p-10 text-center flex flex-col items-center justify-center space-y-3 bg-card border border-border shadow-card">
          <p className="text-[15px] font-semibold text-foreground">
            No matching risk profiles for the selected filter
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedStrategyId('ALL');
              setSelectedPeriod('ALL');
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {patternProfiles.map(({ pattern, metrics }) => {
            const isSmallSample = metrics.totalTrades < 10;
            const isNegativeExpectancy = metrics.totalTrades >= 5 && metrics.expectancy < 0;
            const defaultRiskAmount = Number(pattern.defaultRisk) || 100;
            const strategyDdThreshold = defaultRiskAmount * 5;
            const isStrategyDdAlert =
              metrics.totalTrades >= 3 && Math.abs(metrics.maxDrawdown) >= strategyDdThreshold;

            const winProb = metrics.winRate / 100;
            const payoffRatio =
              metrics.averageLoss > 0 ? metrics.averageWin / metrics.averageLoss : 0;
            const rawKelly =
              payoffRatio > 0 ? winProb - (1 - winProb) / payoffRatio : 0;
            const halfKellyPct =
              metrics.totalTrades >= 5 && rawKelly > 0
                ? Math.min(5, Math.max(0.25, rawKelly * 50))
                : null;
            const formattedDefaultRisk = `$${defaultRiskAmount.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`;
            const stopRule = pattern.stopLossRules || pattern.stopLossRule;

            return (
              <Card
                key={pattern.id}
                className={`h-full rounded-xl bg-card border border-border p-6 shadow-card flex flex-col justify-between gap-4 font-sans ${
                  pattern.isArchived ? 'opacity-65 border-dashed' : ''
                }`}
              >
                <div className="flex flex-col gap-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <h2 className="text-[22px] leading-[28px] tracking-[-0.015em] font-semibold text-foreground">
                        {pattern.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground uppercase">
                          {pattern.category}
                        </span>
                        <span className="font-mono text-[11px] leading-[15px] font-medium px-3 py-1 rounded-full bg-muted text-foreground">
                          {pattern.timeframe}
                        </span>
                        <Badge
                          variant={pattern.direction === 'BULLISH' ? 'profit' : 'loss'}
                          className="border-transparent px-3 py-1 text-[11px] leading-[14px] tracking-[0.03em] font-semibold"
                        >
                          {pattern.direction}
                        </Badge>
                        {pattern.isArchived && (
                          <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground uppercase">
                            ARCHIVED
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground block">
                        Default Risk
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        {formattedDefaultRisk}
                      </span>
                    </div>
                  </div>

                  {/* Warnings */}
                  {isSmallSample && (
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-md bg-surface-low dark:bg-muted border border-border">
                      <AlertTriangle className="w-[18px] h-[18px] text-warning shrink-0" />
                      <span className="text-[13px] leading-[19px] text-muted-foreground tabular-nums">
                        Small sample size ({metrics.totalTrades} / 10 trades). Metrics are preliminary.
                      </span>
                    </div>
                  )}

                  {isNegativeExpectancy && (
                    <AlertBanner
                      type="warning"
                      title="Negative Expectancy Alert"
                      message="This pattern currently has negative mathematical expectancy. Consider pausing or reducing position size."
                    />
                  )}

                  {isStrategyDdAlert && (
                    <AlertBanner
                      type="error"
                      title="Per-Strategy Drawdown Alert (5R+)"
                      message={`Max drawdown (${formatCurrency(-Math.abs(metrics.maxDrawdown))}) exceeded 5x default risk (${formatCurrency(-strategyDdThreshold)}).`}
                    />
                  )}

                  {/* 3x2 Metrics Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="rounded-md bg-surface-low dark:bg-muted p-3.5 flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground">
                        Expectancy / Trade
                      </span>
                      <span
                        className={`text-[18px] leading-[24px] tracking-[-0.01em] font-semibold tabular-nums ${
                          metrics.expectancy > 0
                            ? 'text-profit-text'
                            : metrics.expectancy < 0
                            ? 'text-loss-text'
                            : 'text-foreground'
                        }`}
                      >
                        {formatCurrency(metrics.expectancy)}
                      </span>
                    </div>

                    <div className="rounded-md bg-surface-low dark:bg-muted p-3.5 flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground">
                        Win Rate
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        {formatPercent(metrics.winRate)}
                      </span>
                    </div>

                    <div className="rounded-md bg-surface-low dark:bg-muted p-3.5 flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground">
                        Profit Factor
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        {metrics.profitFactor === Infinity
                          ? '∞'
                          : metrics.profitFactor
                          ? formatNumber(metrics.profitFactor)
                          : '—'}
                      </span>
                    </div>

                    <div className="rounded-md bg-surface-low dark:bg-muted p-3.5 flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground">
                        Avg R-Multiple
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        {formatRMultiple(metrics.averageR)}
                      </span>
                    </div>

                    <div className="rounded-md bg-surface-low dark:bg-muted p-3.5 flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground">
                        Max Drawdown
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-loss-text tabular-nums">
                        {metrics.maxDrawdown ? formatCurrency(-Math.abs(metrics.maxDrawdown)) : '$0.00'}
                      </span>
                    </div>

                    <div className="rounded-md bg-surface-low dark:bg-muted p-3.5 flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground">
                        Losing Streak
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        {metrics.longestLosingStreak} trades
                      </span>
                    </div>
                  </div>
                </div>

                {/* Safe Sizing & Entry / Stop Rules Footer */}
                <div className="rounded-md bg-surface-low border border-border p-3.5 flex flex-col gap-2 text-[13px] leading-[19px] text-muted-foreground">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border text-xs">
                    <span>
                      <strong className="text-foreground">Safe Sizing (Half-Kelly):</strong>{' '}
                      <span className="font-mono font-semibold text-foreground">
                        {halfKellyPct ? `${halfKellyPct.toFixed(2)}% / trade` : 'Need 5+ trades & edge'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      5R DD Limit: {formatCurrency(-strategyDdThreshold)}
                    </span>
                  </div>
                  <p>
                    <span className="font-semibold text-foreground">Entry:</span>{' '}
                    {pattern.entryRules || 'Not specified'}
                  </p>
                  <p>
                    <span className="font-semibold text-foreground">Stop:</span>{' '}
                    {stopRule || 'Not specified'}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
