import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { formatCurrency, formatPercent, formatDate } from '@/utils/formatters';
import { Activity } from 'lucide-react';
import { ChartCardSkeleton } from '@/components/ui/Skeleton';

export function WinRateCurveCard({ metrics, trades = [], strategyName = 'All Strategies', isLoading = false }) {
  const {
    winRate = 0,
    winningTrades = 0,
    losingTrades = 0,
    expectancy = 0,
    netPnL = 0,
  } = metrics || {};

  const curveData = useMemo(() => {
    if (!trades || trades.length === 0) return [];

    const sorted = [...trades].sort((a, b) => {
      const dateDiff = new Date(a.dateClosed) - new Date(b.dateClosed);
      if (dateDiff !== 0) return dateDiff;
      const timeA = Number(a.closedTime || (a.createdAt ? new Date(a.createdAt).getTime() : 0));
      const timeB = Number(b.closedTime || (b.createdAt ? new Date(b.createdAt).getTime() : 0));
      return timeA - timeB;
    });

    let runningPnL = 0;
    let runningWins = 0;

    return sorted.map((t, index) => {
      const pnl = Number(t.netPnL) || 0;
      runningPnL += pnl;
      if (pnl > 0) runningWins++;

      const rollingWinRate = ((runningWins / (index + 1)) * 100).toFixed(1);

      return {
        index: index + 1,
        date: formatDate(t.dateClosed, 'MMM dd'),
        symbol: t.symbol,
        netPnL: pnl,
        cumulativePnL: Number(runningPnL.toFixed(2)),
        rollingWinRate: Number(rollingWinRate),
      };
    });
  }, [trades]);

  const isProfitable = netPnL >= 0;
  const curveColor = isProfitable ? '#10B981' : '#EF4444';
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (isLoading) {
    return <ChartCardSkeleton className="h-full" />;
  }

  return (
    <article className="h-full rounded-xl bg-card border border-border p-6 flex flex-col justify-between gap-6 shadow-card font-sans">
      <div className="flex flex-col gap-4">
        <header className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-foreground shrink-0">
              <Activity className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground leading-tight">
                Win Rate &amp; Performance
              </h2>
              <p className="text-[13px] text-muted-foreground">{strategyName}</p>
            </div>
          </div>
          <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-muted text-foreground tabular-nums shrink-0">
            {winningTrades}W · {losingTrades}L
          </span>
        </header>

        {/* 3 Summary Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-md bg-surface-low dark:bg-muted p-3 flex flex-col gap-1 min-w-0">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground">Win Rate</span>
            <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums truncate">
              {formatPercent(winRate)}
            </span>
          </div>
          <div className="rounded-md bg-surface-low dark:bg-muted p-3 flex flex-col gap-1 min-w-0">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground">Net P&amp;L</span>
            <span
              className={`text-base sm:text-lg font-semibold tabular-nums truncate ${
                isProfitable ? 'text-profit-text' : 'text-loss-text'
              }`}
            >
              {formatCurrency(netPnL)}
            </span>
          </div>
          <div className="rounded-md bg-surface-low dark:bg-muted p-3 flex flex-col gap-1 min-w-0">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground">Expectancy</span>
            <span
              className={`text-base sm:text-lg font-semibold tabular-nums truncate ${
                expectancy >= 0 ? 'text-profit-text' : 'text-loss-text'
              }`}
            >
              {formatCurrency(expectancy)}
            </span>
          </div>
        </div>
      </div>

      {/* Equity Curve */}
      <div className="w-full h-72 rounded-md bg-surface-low p-3 border border-border">
        {curveData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={curveData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="performanceCurveGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={curveColor} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={curveColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="date"
                minTickGap={24}
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
              />
              <YAxis
                width={50}
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                tickFormatter={(v) =>
                  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
                }
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="rounded-md p-3 text-xs space-y-1 font-sans bg-popover text-popover-foreground border border-border shadow-popover">
                        <p className="font-semibold text-foreground">
                          Trade #{data.index} · {data.date} ({data.symbol})
                        </p>
                        <p className={`font-mono tabular-nums font-medium ${data.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          Trade: {formatCurrency(data.netPnL)}
                        </p>
                        <p className={`font-mono tabular-nums font-semibold ${data.cumulativePnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          Equity: {formatCurrency(data.cumulativePnL)}
                        </p>
                        <p className="font-mono tabular-nums text-muted-foreground">
                          Win Rate: {data.rollingWinRate}%
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="2 2" />
              <Area
                type="monotone"
                dataKey="cumulativePnL"
                baseValue={0}
                stroke={curveColor}
                strokeWidth={2.5}
                dot={{ r: 2, fill: curveColor, strokeWidth: 0 }}
                activeDot={{ r: 5, fill: curveColor }}
                fillOpacity={1}
                fill="url(#performanceCurveGradient)"
                isAnimationActive={!prefersReducedMotion}
                animationDuration={400}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
            No data for this period
          </div>
        )}
      </div>
    </article>
  );
}
