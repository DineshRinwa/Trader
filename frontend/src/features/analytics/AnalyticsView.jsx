import React, { useMemo, useRef, useState } from 'react';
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
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Coins,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { PermanentArchiveCard } from './PermanentArchiveCard';
import { AnalyticsInsights } from './AnalyticsInsights';
import { ChartCardSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton';

export function AnalyticsView({ trades = [], patterns = [], isLoading = false, headerExtra = null }) {
  const [selectedSymbol, setSelectedSymbol] = useState('ALL');
  const [zoomState, setZoomState] = useState({ key: '', start: 0, count: null });
  const strategyTableRef = useRef(null);
  const dragStartRef = useRef(null);

  const scrollHorizontally = (ref, step = 240) => {
    const el = ref.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 16;
    el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step, behavior: 'smooth' });
  };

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

  const totalPts = chartData.length;
  const filterKey = `${selectedSymbol}-${totalPts}`;
  const activeZoom = zoomState.key === filterKey ? zoomState : { key: filterKey, start: 0, count: null };
  const visibleCount = activeZoom.count ? Math.min(totalPts, Math.max(6, activeZoom.count)) : totalPts;
  const maxStart = Math.max(0, totalPts - visibleCount);
  const visibleStart = Math.min(activeZoom.start, maxStart);
  const visibleChartData = useMemo(
    () => chartData.slice(visibleStart, visibleStart + visibleCount),
    [chartData, visibleStart, visibleCount]
  );
  const isZoomed = totalPts > 6 && visibleCount < totalPts;

  const handleZoomIn = () => {
    if (totalPts <= 6) return;
    setZoomState((prev) => {
      const cur = prev.key === filterKey ? prev : { key: filterKey, start: 0, count: null };
      const curCount = cur.count ? Math.min(totalPts, cur.count) : totalPts;
      const nextCount = Math.max(6, Math.round(curCount * 0.65));
      const curEnd = Math.min(totalPts, (cur.count ? cur.start : 0) + curCount);
      const nextStart = Math.max(0, curEnd - nextCount);
      return { key: filterKey, start: nextStart, count: nextCount };
    });
  };

  const handleZoomOut = () => {
    setZoomState((prev) => {
      const cur = prev.key === filterKey ? prev : { key: filterKey, start: 0, count: null };
      if (!cur.count) return cur;
      const nextCount = Math.min(totalPts, Math.round(cur.count * 1.45));
      if (nextCount >= totalPts) return { key: filterKey, start: 0, count: null };
      const curEnd = Math.min(totalPts, cur.start + cur.count);
      const nextStart = Math.max(0, curEnd - nextCount);
      return { key: filterKey, start: nextStart, count: nextCount };
    });
  };

  const handlePan = (dir) => {
    const step = Math.max(1, Math.round(visibleCount * 0.35));
    setZoomState({
      key: filterKey,
      start: Math.max(0, Math.min(maxStart, visibleStart + dir * step)),
      count: visibleCount,
    });
  };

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
              className="w-full sm:w-auto sm:min-w-[155px]"
              listClassName="max-h-[204px]"
            />
            {headerExtra}
          </>
        }
      />

      {/* 1. Cumulative P&L Curve & Trade Outcomes */}
      {isLoading ? (
        <ChartCardSkeleton showStats={false} />
      ) : (
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4 text-foreground" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                  Cumulative P&amp;L &amp; Trajectory
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  Bars indicate individual trade outcomes, line illustrates cumulative equity
                </p>
              </div>
            </div>
            {chartData.length > 0 && (
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto sm:ml-auto shrink-0">
                <span className="text-xs text-foreground font-medium bg-surface-low px-3 py-1 rounded-full border border-border tabular-nums whitespace-nowrap">
                  {isZoomed
                    ? `${visibleStart + 1}–${visibleStart + visibleChartData.length} of ${totalPts}`
                    : `${totalPts} Trades Plotted`}
                </span>
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full border border-border bg-surface-low">
                  {isZoomed && (
                    <button
                      type="button"
                      onClick={() => handlePan(-1)}
                      disabled={visibleStart <= 0}
                      aria-label="Pan chart left"
                      title="Earlier trades"
                      className="w-6 h-6 rounded-full inline-flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={!isZoomed}
                    aria-label="Zoom out chart"
                    title="Zoom out"
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={totalPts <= 6 || visibleCount <= 6}
                    aria-label="Zoom in chart"
                    title="Zoom in"
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {isZoomed && (
                    <>
                      <button
                        type="button"
                        onClick={() => handlePan(1)}
                        disabled={visibleStart >= maxStart}
                        aria-label="Pan chart right"
                        title="Later trades"
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomState({ key: filterKey, start: 0, count: null })}
                        aria-label="Reset chart zoom"
                        title="Show all trades"
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                if (e.deltaY < 0) handleZoomIn();
                else handleZoomOut();
              }
            }}
            onPointerDown={(e) => {
              if (!isZoomed) return;
              dragStartRef.current = { x: e.clientX, start: visibleStart };
            }}
            onPointerMove={(e) => {
              if (!dragStartRef.current || !isZoomed) return;
              const dx = e.clientX - dragStartRef.current.x;
              const pxPerTrade = 18;
              const shift = Math.round(-dx / pxPerTrade);
              if (shift !== 0) {
                const nextStart = Math.max(0, Math.min(maxStart, dragStartRef.current.start + shift));
                setZoomState({ key: filterKey, start: nextStart, count: visibleCount });
              }
            }}
            onPointerUp={() => {
              dragStartRef.current = null;
            }}
            onPointerLeave={() => {
              dragStartRef.current = null;
            }}
            className={`h-64 sm:h-80 w-full rounded-lg bg-surface-low border border-border p-3 sm:p-4 touch-pan-y select-none ${isZoomed ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
          >
            {visibleChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={visibleChartData}
                  margin={{ top: 14, right: 14, left: 0, bottom: 10 }}
                  barCategoryGap="20%"
                >
                  <defs>
                    <linearGradient id="analyticsEquityGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" minTickGap={24} tickMargin={8} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
                  <YAxis
                    width={56}
                    padding={{ top: 14, bottom: 14 }}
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
                  <Bar dataKey="netPnL" maxBarSize={28} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                    {visibleChartData.map((entry, index) => (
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
                    isAnimationActive={false}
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
      {isLoading ? (
        <ChartCardSkeleton showStats={false} />
      ) : strategyChartData.length > 0 && (
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-foreground" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                  Capital Contribution by Strategy
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  Compares total realized profit/loss produced by each trading pattern
                </p>
              </div>
            </div>
          </div>

          <div className="h-60 sm:h-72 w-full rounded-lg bg-surface-low border border-border p-3 sm:p-4 touch-pan-y">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={strategyChartData} margin={{ top: 14, right: 14, left: 0, bottom: 10 }} barCategoryGap="24%">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tickMargin={8} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
                <YAxis
                  width={56}
                  padding={{ top: 14, bottom: 14 }}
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
                <Bar dataKey="netPnL" maxBarSize={48} radius={[3, 3, 0, 0]} isAnimationActive={false}>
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
      {isLoading ? (
        <TableCardSkeleton rows={4} />
      ) : (
        <div className="rounded-xl p-4 sm:p-6 space-y-4 bg-card border border-border shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-border">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 text-foreground" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                  Strategy Edge Leaderboard
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  Ranked comparison of win rates, profit factors, drawdowns, and edge verdicts
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 w-full sm:w-auto sm:ml-auto shrink-0">
              <span className="text-xs font-medium text-muted-foreground bg-surface-low px-3 py-1 rounded-full border border-border tabular-nums whitespace-nowrap">
                {patterns.length} strategies tracked
              </span>
              <button
                type="button"
                onClick={() => scrollHorizontally(strategyTableRef, 240)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                title="Scroll table horizontally"
              >
                <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                <span>Scroll table</span>
              </button>
            </div>
          </div>

          <div ref={strategyTableRef} className="overflow-x-auto rounded-lg border border-border">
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
      )}
    </div>
  );
}
