import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Area,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { calculateStrategyEdge } from '@/utils/calculations';
import {
  Trophy,
  Activity,
  Layers,
  Coins,
} from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { PermanentArchiveCard } from './PermanentArchiveCard';
import { AnalyticsInsights } from './AnalyticsInsights';
import { ChartCardSkeleton } from '@/components/ui/Skeleton';

export function AnalyticsView({ trades = [], patterns = [], isLoading = false, headerExtra = null }) {
  const [selectedSymbol, setSelectedSymbol] = useState('ALL');

  const symbolOptions = useMemo(() => {
    const counts = new Map();
    for (const t of trades) {
      const sym = String(t.symbol || '').toUpperCase();
      if (!sym) continue;
      counts.set(sym, (counts.get(sym) || 0) + 1);
    }
    const sorted = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
    return [
      { value: 'ALL', label: 'All Coins', icon: Coins, badge: `${trades.length}` },
      ...sorted.map((sym) => ({
        value: sym,
        label: sym,
        badge: `${counts.get(sym)}`,
      })),
    ];
  }, [trades]);

  const activeTrades = useMemo(() => {
    if (selectedSymbol === 'ALL') return trades;
    return trades.filter((t) => String(t.symbol || '').toUpperCase() === selectedSymbol);
  }, [trades, selectedSymbol]);

  // Generate chronologically sorted chart data with bucketed and cumulative P&L
  const chartData = useMemo(() => {
    if (!activeTrades || activeTrades.length === 0) return [];

    const sorted = [...activeTrades].sort((a, b) => {
      const dateDiff = new Date(a.dateClosed) - new Date(b.dateClosed);
      if (dateDiff !== 0) return dateDiff;
      const timeA = a.closedTime || a.createdAt || '';
      const timeB = b.closedTime || b.createdAt || '';
      return String(timeA).localeCompare(String(timeB));
    });

    let runningTotal = 0;
    return sorted.map((t) => {
      const pnl = Number(t.netPnL) || 0;
      runningTotal += pnl;
      return {
        date: formatDate(t.dateClosed, 'MMM dd'),
        symbol: t.symbol,
        netPnL: pnl,
        cumulativePnL: Number(runningTotal.toFixed(2)),
      };
    });
  }, [activeTrades]);

  // Compute quantitative strategy rankings & leaderboard data
  const strategyLeaderboard = useMemo(() => {
    return patterns.map((pat) => {
      const patTrades = activeTrades.filter((t) => t.patternId === pat.id);
      const edge = calculateStrategyEdge(patTrades);
      return {
        pattern: pat,
        edge,
        netPnL: edge.netPnL,
        winRate: edge.winRate,
        profitFactor: edge.profitFactor,
        expectancy: edge.expectancy,
        maxDrawdown: edge.maxDrawdown,
        totalTrades: edge.totalTrades,
      };
    }).sort((a, b) => b.netPnL - a.netPnL); // Rank from highest to lowest Net PnL
  }, [patterns, activeTrades]);

  // Strategy Comparison Bar Chart Data
  const strategyChartData = useMemo(() => {
    return strategyLeaderboard
      .filter((item) => item.totalTrades > 0)
      .map((item) => ({
        name: item.pattern.name,
        netPnL: item.netPnL,
        winRate: Number(item.winRate.toFixed(1)),
        trades: item.totalTrades,
      }));
  }, [strategyLeaderboard]);

  return (
    <div className="space-y-8 font-sans animate-fade-in">
      {/* Filtered KPI Header & 4-Column KPI Strip */}
      <PermanentArchiveCard
        trades={activeTrades}
        isLoading={isLoading}
        headerExtra={
          <>
            <Dropdown
              label="Coin"
              value={selectedSymbol}
              onChange={setSelectedSymbol}
              options={symbolOptions}
              icon={Coins}
              placeholder="All Coins"
              className="min-w-[155px]"
              listClassName="max-h-[204px]"
            />
            {headerExtra}
          </>
        }
      />

      {/* 1. Cumulative P&L Curve & Trade Outcomes */}
      {isLoading ? (
        <ChartCardSkeleton />
      ) : (
      <div className="rounded-xl p-6 space-y-5 bg-card border border-border shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 text-foreground" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground tracking-tight">
                Cumulative P&amp;L &amp; Trade Trajectory
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Bars indicate individual trade outcomes, line illustrates cumulative equity
              </p>
            </div>
          </div>
          {chartData.length > 0 && (
            <span className="text-xs text-foreground font-medium bg-surface-low px-3 py-1 rounded-full border border-border tabular-nums">
              {chartData.length} Trades Plotted
            </span>
          )}
        </div>

        <div className="h-80 w-full min-h-[320px] rounded-lg bg-surface-low border border-border p-4">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsEquityGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" minTickGap={24} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
                <YAxis
                  width={56}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  tickFormatter={(v) =>
                    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
                  }
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-popover p-3.5 rounded-md text-xs space-y-1 font-sans border border-border text-popover-foreground shadow-popover">
                          <p className="text-sm font-semibold text-foreground">
                            {data.date} — {data.symbol}
                          </p>
                          <p className={data.netPnL >= 0 ? 'text-profit-text tabular-nums font-medium' : 'text-loss-text tabular-nums font-medium'}>
                            Trade: {formatCurrency(data.netPnL)}
                          </p>
                          <p className="text-foreground tabular-nums font-semibold">
                            Cumulative: {formatCurrency(data.cumulativePnL)}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="2 2" />
                <Bar dataKey="netPnL" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={350}>
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={(entry.netPnL || 0) >= 0 ? '#10B981' : '#EF4444'}
                    />
                  ))}
                </Bar>
                <Area
                  type="monotone"
                  dataKey="cumulativePnL"
                  baseValue={0}
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#analyticsEquityGradient)"
                  dot={{ r: 2.5, fill: '#10B981' }}
                  isAnimationActive={true}
                  animationDuration={400}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 bg-muted/20 rounded-lg border border-dashed border-border">
              <Activity className="w-8 h-8 text-muted-foreground mb-2 opacity-40" />
              <p className="text-base font-semibold text-foreground">No Trades to Chart Yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Click &quot;Auto-Sync &amp; Archive&quot; above or import a Bybit CSV to plot your trades and equity curve.
              </p>
            </div>
          )}
        </div>
      </div>
      )}

      {/* 2. Strategy Net P&L Contribution Bar Chart */}
      {strategyChartData.length > 0 && (
        <div className="rounded-xl p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-foreground" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground tracking-tight">
                  Capital Contribution by Strategy
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Compares total realized profit/loss produced by each trading pattern
                </p>
              </div>
            </div>
          </div>

          <div className="h-72 w-full rounded-lg bg-surface-low border border-border p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={strategyChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
                <YAxis
                  width={56}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  tickFormatter={(v) =>
                    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
                  }
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-popover p-3.5 rounded-md text-xs space-y-1 font-sans border border-border text-popover-foreground shadow-popover">
                          <p className="text-sm font-semibold text-foreground">{data.name}</p>
                          <p className={data.netPnL >= 0 ? 'text-profit-text tabular-nums font-medium' : 'text-loss-text tabular-nums font-medium'}>
                            Net P&amp;L: {formatCurrency(data.netPnL)}
                          </p>
                          <p className="text-muted-foreground text-xs tabular-nums">
                            Win Rate: {data.winRate}% ({data.trades} trades)
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="2 2" />
                <Bar dataKey="netPnL" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={350}>
                  {strategyChartData.map((entry, index) => (
                    <Cell
                      key={`strategy-cell-${index}`}
                      fill={(entry.netPnL || 0) >= 0 ? '#10B981' : '#EF4444'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 3. Drawdown, Fee Drag, Long/Short, Session, Duration & Coin Insights */}
      <AnalyticsInsights trades={activeTrades} isLoading={isLoading} />

      {/* 4. Strategy Edge & Drawdown Leaderboard Table */}
      <div className="rounded-xl p-6 space-y-5 bg-card border border-border shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-foreground" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground tracking-tight">
                Strategy Edge &amp; Drawdown Leaderboard
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Ranked comparison of win rates, profit factors, drawdowns, and mathematical edge verdicts
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-muted-foreground bg-surface-low px-3 py-1 rounded-full border border-border tabular-nums">
            {patterns.length} strategies tracked
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left border-collapse text-xs font-sans">
            <thead>
              <tr className="border-b border-border bg-surface-low text-muted-foreground uppercase text-[11px] tracking-wider font-medium">
                <th className="py-3 px-3.5">Rank</th>
                <th className="py-3 px-3.5">Strategy Name</th>
                <th className="py-3 px-3.5">Trades (Pass/Fail)</th>
                <th className="py-3 px-3.5 text-right">Win Rate</th>
                <th className="py-3 px-3.5 text-right">Net P&amp;L</th>
                <th className="py-3 px-3.5 text-right">Profit Factor</th>
                <th className="py-3 px-3.5 text-right">Expectancy</th>
                <th className="py-3 px-3.5 text-right">Max Drawdown</th>
                <th className="py-3 px-3.5 text-center">Edge Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {strategyLeaderboard.map((item, idx) => {
                const { pattern, edge } = item;
                const isProfitable = edge.netPnL >= 0;

                return (
                  <tr
                    key={pattern.id}
                    className="hover:bg-surface-low transition-colors"
                  >
                    {/* Rank */}
                    <td className="py-3 px-3.5 text-muted-foreground font-mono font-medium">
                      #{idx + 1}
                    </td>

                    {/* Strategy Name & Category */}
                    <td className="py-3 px-3.5">
                      <div className="font-semibold text-sm text-foreground">
                        {pattern.name}
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                        <span>{pattern.category}</span>
                        <span>•</span>
                        <span>{pattern.timeframe}</span>
                        <span>•</span>
                        <span className={pattern.direction === 'BULLISH' ? 'text-profit-text' : 'text-loss-text'}>
                          {pattern.direction}
                        </span>
                      </div>
                    </td>

                    {/* Trades Pass / Fail */}
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1 text-xs tabular-nums font-mono">
                        <span className="text-profit-text font-medium">{edge.passCount}W</span>
                        <span className="text-muted-foreground">/</span>
                        <span className="text-loss-text font-medium">{edge.failCount}L</span>
                        <span className="text-muted-foreground text-[11px]">({edge.totalTrades})</span>
                      </div>
                    </td>

                    {/* Win Rate */}
                    <td className="py-3 px-3.5 text-right font-semibold text-foreground tabular-nums font-mono text-xs">
                      {edge.winRate.toFixed(1)}%
                    </td>

                    {/* Net P&L */}
                    <td className={`py-3 px-3.5 text-right font-mono tabular-nums text-sm font-semibold ${isProfitable ? 'text-profit-text' : 'text-loss-text'}`}>
                      {formatCurrency(edge.netPnL)}
                    </td>

                    {/* Profit Factor */}
                    <td className="py-3 px-3.5 text-right text-foreground tabular-nums font-mono text-xs">
                      {edge.profitFactor !== null
                        ? edge.profitFactor === Infinity
                          ? '∞'
                          : edge.profitFactor.toFixed(2)
                        : '—'}
                    </td>

                    {/* Expectancy */}
                    <td className={`py-3 px-3.5 text-right font-mono text-xs tabular-nums ${edge.expectancy >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                      {formatCurrency(edge.expectancy)}
                    </td>

                    {/* Max Drawdown */}
                    <td className="py-3 px-3.5 text-right text-loss-text font-mono text-xs tabular-nums">
                      {formatCurrency(-Math.abs(edge.maxDrawdown))}
                    </td>

                    {/* Edge Verdict */}
                    <td className="py-3 px-3.5 text-center">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold border inline-block bg-surface-low text-foreground border-border uppercase tracking-wider">
                        {edge.verdict.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
