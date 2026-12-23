import React, { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, ReferenceLine } from 'recharts';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { KpiStripSkeleton, ChartCardSkeleton } from '@/components/ui/Skeleton';
import { DailyRiskGuardrailsCard } from './DailyRiskGuardrailsCard';
import { PERIOD_FILTERS, PERIOD_LABELS } from '@/constants/timeframes';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { formatCurrency, formatPercent, formatNumber, formatRMultiple } from '@/utils/formatters';
import { bybitService } from '@/services/bybitService';
import { useGlobalData } from '@/context/GlobalDataContext';
import {
  AlertTriangle,
  ArrowUpDown,
  ArrowUpRight,
  Clock,
  Layers,
  Shield,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'DEFAULT', label: 'Default Order' },
  { value: 'MAX_DD', label: 'Highest Drawdown' },
  { value: 'WORST_EXPECTANCY', label: 'Worst Expectancy' },
  { value: 'BEST_EXPECTANCY', label: 'Best Expectancy' },
  { value: 'MOST_TRADES', label: 'Most Trades' },
];

export function RiskProfileView({
  patterns = [],
  trades = [],
  isLoading = false,
  readOnly = false,
  onSelectStrategyAnalytics,
}) {
  const { serverStatus } = useGlobalData();
  const [selectedStrategyId, setSelectedStrategyId] = useState('ALL');
  const [selectedPeriod, setSelectedPeriod] = useState('ALL');
  const [sortBy, setSortBy] = useState('DEFAULT');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [accountEquityUsdt, setAccountEquityUsdt] = useState(null);

  useEffect(() => {
    if (serverStatus === 'disconnected') return undefined;
    let cancelled = false;
    bybitService
      .getStatus()
      .then((res) => {
        if (cancelled) return;
        const raw = res?.balance?.totalEquityUsdt ?? res?.balance?.totalEquity;
        const num = Number(raw);
        if (Number.isFinite(num) && num > 0) {
          setAccountEquityUsdt(num);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [serverStatus]);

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

  // Compute risk profile + mini equity sparkline for each visible pattern
  const patternProfiles = useMemo(() => {
    return visiblePatterns.map((pat) => {
      const patTrades = periodFilteredTrades
        .filter((t) => t.patternId === pat.id)
        .sort((a, b) => {
          const dateDiff = new Date(a.dateClosed) - new Date(b.dateClosed);
          if (dateDiff !== 0) return dateDiff;
          return String(a.closedTime || a.createdAt || '').localeCompare(String(b.closedTime || b.createdAt || ''));
        });
      const metrics = calculatePerformanceMetrics(patTrades);
      const defaultRiskAmount = Number(pat.defaultRisk) || 100;
      const strategyDdThreshold = defaultRiskAmount * 5;
      const isNegativeExpectancy = metrics.totalTrades >= 5 && metrics.expectancy < 0;
      const isStrategyDdAlert =
        metrics.totalTrades >= 3 && Math.abs(metrics.maxDrawdown) >= strategyDdThreshold;
      const hasAlert = isNegativeExpectancy || isStrategyDdAlert || metrics.currentLosingStreak >= 3;

      let running = 0;
      const sparkline = patTrades.map((t, i) => {
        running += Number(t.netPnL) || 0;
        return {
          idx: i + 1,
          equity: Number(running.toFixed(2)),
        };
      });

      return {
        pattern: pat,
        metrics,
        sparkline,
        hasAlert,
        isNegativeExpectancy,
        isStrategyDdAlert,
        defaultRiskAmount,
        strategyDdThreshold,
      };
    });
  }, [visiblePatterns, periodFilteredTrades]);

  const alertCount = useMemo(
    () => patternProfiles.filter((p) => p.hasAlert).length,
    [patternProfiles]
  );

  const displayedProfiles = useMemo(() => {
    const filtered = alertsOnly ? patternProfiles.filter((p) => p.hasAlert) : patternProfiles;
    if (sortBy === 'DEFAULT') return filtered;
    const copy = [...filtered];
    if (sortBy === 'MAX_DD') {
      copy.sort((a, b) => Math.abs(b.metrics.maxDrawdown) - Math.abs(a.metrics.maxDrawdown));
    } else if (sortBy === 'WORST_EXPECTANCY') {
      copy.sort((a, b) => a.metrics.expectancy - b.metrics.expectancy);
    } else if (sortBy === 'BEST_EXPECTANCY') {
      copy.sort((a, b) => b.metrics.expectancy - a.metrics.expectancy);
    } else if (sortBy === 'MOST_TRADES') {
      copy.sort((a, b) => b.metrics.totalTrades - a.metrics.totalTrades);
    }
    return copy;
  }, [patternProfiles, alertsOnly, sortBy]);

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

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <Dropdown
            label="Strategy"
            value={selectedStrategyId}
            onChange={setSelectedStrategyId}
            options={strategyOptions}
            icon={Layers}
            placeholder="All Strategies"
            className="w-full sm:w-auto sm:min-w-[180px]"
            listClassName="max-h-[204px]"
          />
          <Dropdown
            label="Period"
            value={selectedPeriod}
            onChange={setSelectedPeriod}
            options={periodOptions}
            icon={Clock}
            placeholder="Select Period"
            className="w-full sm:w-auto sm:min-w-[155px]"
          />
          <Dropdown
            label="Sort"
            value={sortBy}
            onChange={setSortBy}
            options={SORT_OPTIONS}
            icon={ArrowUpDown}
            placeholder="Default Order"
            className="w-full sm:w-auto sm:min-w-[165px]"
          />
          <button
            type="button"
            onClick={() => setAlertsOnly((v) => !v)}
            className={`inline-flex h-10 w-full sm:w-auto items-center justify-center gap-1.5 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              alertsOnly
                ? 'bg-loss-surface text-on-loss-surface border-loss/40'
                : 'bg-card text-foreground border-border hover:bg-muted'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Alerts Only{alertCount > 0 ? ` (${alertCount})` : ''}</span>
          </button>
        </div>
      </div>

      {!isLoading && (
        <DailyRiskGuardrailsCard
          trades={trades}
          patternProfiles={patternProfiles}
          accountEquityUsdt={accountEquityUsdt}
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
      ) : displayedProfiles.length === 0 ? (
        <div className="rounded-xl p-10 text-center flex flex-col items-center justify-center space-y-3 bg-card border border-border shadow-card">
          <p className="text-[15px] font-semibold text-foreground">
            {alertsOnly
              ? 'No active risk alerts across matching setups'
              : 'No matching risk profiles for the selected filter'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedStrategyId('ALL');
              setSelectedPeriod('ALL');
              setSortBy('DEFAULT');
              setAlertsOnly(false);
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {displayedProfiles.map(({
            pattern,
            metrics,
            sparkline,
            isNegativeExpectancy,
            isStrategyDdAlert,
            defaultRiskAmount,
            strategyDdThreshold,
          }) => {
            const isSmallSample = metrics.totalTrades < 10;

            const winProb = metrics.winRate / 100;
            const payoffRatio =
              metrics.averageLoss > 0 ? metrics.averageWin / metrics.averageLoss : 0;
            const rawKelly =
              payoffRatio > 0 ? winProb - (1 - winProb) / payoffRatio : 0;
            const halfKellyPct =
              metrics.totalTrades >= 5 && rawKelly > 0
                ? Math.min(5, Math.max(0.25, rawKelly * 50))
                : null;
            const halfKellyUsd =
              halfKellyPct && accountEquityUsdt
                ? (accountEquityUsdt * halfKellyPct) / 100
                : null;
            const sparkGradientId = `risk-spark-${pattern.id}`;
            const sparkColor = metrics.netPnL >= 0 ? '#10B981' : '#EF4444';
            const ddPct = strategyDdThreshold > 0
              ? Math.min(100, (Math.abs(metrics.maxDrawdown) / strategyDdThreshold) * 100)
              : 0;
            const ddBarColor =
              ddPct >= 100 ? 'bg-loss' : ddPct >= 75 ? 'bg-warning' : 'bg-profit';
            const healthBadge = isStrategyDdAlert
              ? { label: 'DD Alert', variant: 'loss' }
              : isNegativeExpectancy
              ? { label: 'Negative Edge', variant: 'loss' }
              : isSmallSample
              ? { label: 'Preliminary', variant: 'neutral' }
              : { label: 'Healthy Edge', variant: 'profit' };
            const stopRule = pattern.stopLossRules || pattern.stopLossRule;

            return (
              <Card
                key={pattern.id}
                className={`h-full rounded-2xl bg-card border border-border p-4 sm:p-6 shadow-card flex flex-col justify-between gap-4 font-sans transition-shadow hover:shadow-md ${
                  pattern.isArchived ? 'opacity-65 border-dashed' : ''
                }`}
              >
                <div className="flex flex-col gap-4">
                  {/* Card Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3 pb-3 border-b border-border/70">
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                      <span className={`inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0 mt-0.5 ${
                        metrics.expectancy > 0
                          ? 'bg-profit-surface text-profit-text'
                          : metrics.expectancy < 0
                          ? 'bg-loss-surface text-loss-text'
                          : 'bg-muted text-foreground'
                      }`}>
                        {metrics.expectancy < 0 ? (
                          <TrendingDown className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                        ) : (
                          <TrendingUp className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="flex flex-col gap-1.5 sm:gap-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <h2 className="text-base sm:text-[20px] sm:leading-[26px] tracking-[-0.015em] font-semibold text-foreground break-words">
                            {pattern.name}
                          </h2>
                          <Badge variant={healthBadge.variant} className="text-[11px]">
                            {healthBadge.label}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground uppercase">
                            {pattern.category}
                          </span>
                          <span className="font-mono text-[11px] leading-[15px] font-medium px-2.5 py-0.5 rounded-full bg-muted text-foreground">
                            {pattern.timeframe}
                          </span>
                          <Badge
                            variant={pattern.direction === 'BULLISH' ? 'profit' : 'loss'}
                            className="border-transparent px-2.5 py-0.5 text-[11px] leading-[14px] tracking-[0.03em] font-semibold"
                          >
                            {pattern.direction}
                          </Badge>
                          {pattern.isArchived && (
                            <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground uppercase">
                              ARCHIVED
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg bg-surface-low dark:bg-muted/70 border border-border/60 px-3 py-2 flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase">
                        Default Risk
                      </span>
                      <span className="text-sm sm:text-[17px] sm:leading-[22px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        <AnimatedNumber value={defaultRiskAmount} formatter={formatCurrency} duration={550} />
                      </span>
                    </div>
                  </div>

                  {/* Warnings */}
                  {isSmallSample && (
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-surface-low dark:bg-muted border border-border">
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
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                    <div className="rounded-xl bg-surface-low dark:bg-muted/70 border border-border/60 p-3 sm:p-3.5 flex flex-col gap-1">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase">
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
                        <AnimatedNumber value={metrics.expectancy} formatter={formatCurrency} duration={550} />
                      </span>
                    </div>

                    <div className="rounded-lg bg-surface-low dark:bg-muted/70 border border-border/60 p-3.5 flex flex-col gap-1">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase">
                        Win Rate
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        <AnimatedNumber value={metrics.winRate} formatter={formatPercent} duration={550} />
                      </span>
                    </div>

                    <div className="rounded-lg bg-surface-low dark:bg-muted/70 border border-border/60 p-3.5 flex flex-col gap-1">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase">
                        Profit Factor
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-foreground tabular-nums">
                        {metrics.profitFactor === Infinity ? (
                          '∞'
                        ) : metrics.profitFactor ? (
                          <AnimatedNumber value={metrics.profitFactor} formatter={formatNumber} duration={550} />
                        ) : (
                          '—'
                        )}
                      </span>
                    </div>

                    <div className="rounded-lg bg-surface-low dark:bg-muted/70 border border-border/60 p-3.5 flex flex-col gap-1">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase">
                        Avg R-Multiple
                      </span>
                      <span
                        className={`text-[18px] leading-[24px] tracking-[-0.01em] font-semibold tabular-nums ${
                          metrics.averageR > 0
                            ? 'text-profit-text'
                            : metrics.averageR < 0
                            ? 'text-loss-text'
                            : 'text-foreground'
                        }`}
                      >
                        <AnimatedNumber value={metrics.averageR} formatter={formatRMultiple} duration={550} />
                      </span>
                    </div>

                    <div className="rounded-lg bg-surface-low dark:bg-muted/70 border border-border/60 p-3.5 flex flex-col gap-1">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase">
                        Max Drawdown
                      </span>
                      <span className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-loss-text tabular-nums">
                        <AnimatedNumber
                          value={metrics.maxDrawdown ? -Math.abs(metrics.maxDrawdown) : 0}
                          formatter={formatCurrency}
                          duration={550}
                        />
                      </span>
                    </div>

                    <div className="rounded-xl bg-surface-low dark:bg-muted/70 border border-border/60 p-3 sm:p-3.5 flex flex-col gap-1">
                      <span className="text-[10px] leading-[14px] tracking-[0.04em] font-semibold text-muted-foreground uppercase truncate">
                        Losing Streak
                      </span>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-base sm:text-[18px] leading-[24px] tracking-[-0.01em] font-semibold tabular-nums whitespace-nowrap ${
                            metrics.longestLosingStreak >= 4 ? 'text-loss-text' : 'text-foreground'
                          }`}
                        >
                          <AnimatedNumber
                            value={metrics.longestLosingStreak}
                            formatter={(v) => `Max ${Math.round(v)}`}
                            duration={550}
                          />
                        </span>
                        {metrics.totalTrades > 0 && (
                          <span
                            className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums whitespace-nowrap shrink-0 ${
                              metrics.currentLosingStreak >= 2
                                ? 'bg-loss-surface text-on-loss-surface'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            Now: {metrics.currentLosingStreak}L
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Mini Equity Sparkline */}
                  {sparkline.length >= 2 && (
                    <div className="rounded-lg bg-surface-low dark:bg-muted/50 border border-border/60 px-3.5 pt-2.5 pb-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-muted-foreground uppercase tracking-[0.03em]">
                          Equity Trajectory
                        </span>
                        <span className={`font-mono font-semibold tabular-nums ${metrics.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          {formatCurrency(metrics.netPnL)}
                        </span>
                      </div>
                      <div className="h-14 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={sparkline} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
                            <defs>
                              <linearGradient id={sparkGradientId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={sparkColor} stopOpacity={0.28} />
                                <stop offset="95%" stopColor={sparkColor} stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="2 2" />
                            <Area
                              type="monotone"
                              dataKey="equity"
                              stroke={sparkColor}
                              strokeWidth={1.75}
                              fill={`url(#${sparkGradientId})`}
                              isAnimationActive={true}
                              animationDuration={400}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {/* 5R Drawdown Budget Progress */}
                  <div className="rounded-xl bg-surface-low dark:bg-muted/50 border border-border/60 px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-muted-foreground uppercase tracking-[0.03em] truncate min-w-0">
                        5R Drawdown Budget
                      </span>
                      <span className="font-mono text-foreground tabular-nums whitespace-nowrap shrink-0">
                        {formatCurrency(-Math.abs(metrics.maxDrawdown))} / {formatCurrency(-strategyDdThreshold)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ease-out ${ddBarColor}`}
                        style={{ width: `${ddPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Safe Sizing & Entry / Stop Rules Footer */}
                <div className="rounded-xl bg-surface-low dark:bg-muted/50 border border-border p-3.5 flex flex-col gap-1.5 text-[12px] sm:text-[13px] leading-[18px] sm:leading-[19px] text-muted-foreground">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <strong className="text-foreground truncate">Safe Sizing (Half-Kelly)</strong>
                    {onSelectStrategyAnalytics ? (
                      <button
                        type="button"
                        onClick={() => onSelectStrategyAnalytics(pattern.id)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-primary hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                        title="Open Analytics filtered by this strategy"
                      >
                        <span>{metrics.totalTrades} trades · Analytics</span>
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
                        {metrics.totalTrades} trades recorded
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-xs font-semibold text-foreground tabular-nums pb-1 border-b border-border/70">
                    {halfKellyPct
                      ? `${halfKellyPct.toFixed(2)}% / trade${halfKellyUsd ? ` (~${formatCurrency(halfKellyUsd)})` : ''}`
                      : 'Need 5+ trades & edge'}
                  </p>
                  <p className="line-clamp-2">
                    <span className="font-semibold text-foreground">Entry:</span>{' '}
                    {pattern.entryRules || 'Not specified'}
                  </p>
                  <p className="line-clamp-2">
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
