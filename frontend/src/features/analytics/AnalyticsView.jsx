import React, { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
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
import { calculatePerformanceMetrics, calculateStrategyEdge } from '@/utils/calculations';
import {
  Trophy,
  Activity,
  ChevronLeft,
  ChevronRight,
  Coins,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { AnalyticsCard, AnalyticsCardHeader } from '@/components/ui/KpiCards';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { PermanentArchiveCard } from './PermanentArchiveCard';
import { AnalyticsInsights } from './AnalyticsInsights';
import { ChartCardSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton';

export function AnalyticsView({ trades = [], patterns = [], isLoading = false, headerExtra = null }) {
  const [selectedSymbol, setSelectedSymbol] = useState('ALL');
  const [equityRange, setEquityRange] = useState('ALL');
  const [zoomState, setZoomState] = useState({ key: '', start: 0, count: null });
  const dragStartRef = useRef(null);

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

    let rangeTrades = activeTrades;
    if (equityRange !== 'ALL') {
      const days = equityRange === '1M' ? 30 : 90;
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      rangeTrades = activeTrades.filter((t) => {
        const ts = Number(t.closedTime || (t.dateClosed ? new Date(`${t.dateClosed}T12:00:00Z`).getTime() : 0));
        return ts >= cutoff;
      });
    }

    const sorted = [...rangeTrades].sort((a, b) => {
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
  }, [activeTrades, equityRange]);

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

  const activeMetrics = useMemo(() => calculatePerformanceMetrics(activeTrades), [activeTrades]);

  const peakEquity = useMemo(
    () => chartData.reduce((mx, d) => (d.cumulativePnL > mx ? d.cumulativePnL : mx), 0),
    [chartData]
  );

  const cumulativeCard = isLoading ? (
    <ChartCardSkeleton showStats={false} />
  ) : (
    <AnalyticsCard aria-label="Cumulative P&L and Trade Trajectory" className="relative overflow-hidden h-full">
      <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-profit/10 blur-3xl" aria-hidden="true" />

      <div className="relative space-y-4">
        <AnalyticsCardHeader
          icon={Activity}
          iconClassName="bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0]"
          title="Cumulative P&L"
          subtitle={`${selectedSymbol === 'ALL' ? 'All Coins' : selectedSymbol} · ${totalPts} trades plotted`}
          right={
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-1 rounded-full bg-[#F2F2EE] dark:bg-[#222226] border border-[#D6D6D0] dark:border-[#27272A]">
                {['1M', '3M', 'ALL'].map((rng) => (
                  <button
                    key={rng}
                    type="button"
                    onClick={() => {
                      setEquityRange(rng);
                      setZoomState({ key: '', start: 0, count: null });
                    }}
                    className={`px-3 py-1 rounded-full font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                      equityRange === rng
                        ? 'bg-[#0A0A0A] dark:bg-[#F4F4F5] text-white dark:text-[#0A0A0A]'
                        : 'text-[#5C5C58] dark:text-[#A1A1AA] hover:text-[#0A0A0A] dark:hover:text-white'
                    }`}
                  >
                    {rng}
                  </button>
                ))}
              </div>
              {chartData.length > 0 && (
                <div className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-full border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416]">
                  {isZoomed && (
                    <button
                      type="button"
                      onClick={() => handlePan(-1)}
                      disabled={visibleStart <= 0}
                      aria-label="Pan chart left"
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
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={totalPts <= 6 || visibleCount <= 6}
                    aria-label="Zoom in chart"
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
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomState({ key: filterKey, start: 0, count: null })}
                        aria-label="Reset chart zoom"
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className={`text-[28px] sm:text-[32px] leading-[34px] sm:leading-[38px] font-semibold tracking-[-0.02em] tabular-nums ${activeMetrics.netPnL >= 0 ? 'text-[#0A0A0A] dark:text-[#F4F4F5]' : 'text-[#B91C1C] dark:text-loss'}`}>
              <AnimatedNumber value={activeMetrics.netPnL} formatter={formatCurrency} duration={550} />
            </span>
            {activeTrades.length > 0 && (
              <span className="font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums">
                {`${activeMetrics.winRate.toFixed(0)}% WR`}
              </span>
            )}
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F7F7F5] dark:bg-[#141416] border border-[#D6D6D0] dark:border-[#27272A]">
            <span className="w-1.5 h-1.5 rounded-full bg-profit shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">
              Peak {formatCurrency(peakEquity)} · Max DD {formatCurrency(-activeMetrics.maxDrawdown)}
            </span>
          </div>
        </div>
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
          const shift = Math.round(-dx / 18);
          if (shift !== 0) {
            const nextStart = Math.max(0, Math.min(maxStart, dragStartRef.current.start + shift));
            setZoomState({ key: filterKey, start: nextStart, count: visibleCount });
          }
        }}
        onPointerUp={() => { dragStartRef.current = null; }}
        onPointerLeave={() => { dragStartRef.current = null; }}
        className={`relative h-56 sm:h-64 w-full touch-pan-y select-none ${isZoomed ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        {visibleChartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={visibleChartData} margin={{ top: 22, right: 16, left: 0, bottom: 4 }} barCategoryGap="22%">
              <defs>
                <linearGradient id="analyticsEquityGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity={0.26} />
                  <stop offset="75%" stopColor="#10B981" stopOpacity={0.05} />
                  <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 4" stroke="var(--border)" strokeOpacity={0.65} vertical={false} />
              <XAxis dataKey="date" minTickGap={24} tickMargin={6} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} />
              <YAxis
                width={48}
                padding={{ top: 14, bottom: 10 }}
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
                      <div className="bg-popover p-3 rounded-md text-xs space-y-1 font-sans border border-border text-popover-foreground shadow-popover">
                        <p className="text-sm font-semibold text-foreground">{data.date} — {data.symbol}</p>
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
              <ReferenceLine y={0} stroke="var(--border)" />
              {peakEquity > 0 && (
                <ReferenceLine
                  y={peakEquity}
                  stroke="#10B981"
                  strokeOpacity={0.35}
                  strokeDasharray="4 4"
                  label={{
                    value: `ATH ${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(peakEquity)}`,
                    position: 'insideTopLeft',
                    fill: '#10B981',
                    fontSize: 9,
                    fontWeight: 600,
                  }}
                />
              )}
              <Bar dataKey="netPnL" maxBarSize={14} radius={[4, 4, 4, 4]} isAnimationActive={true} animationDuration={650} animationEasing="ease-out">
                {visibleChartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={(entry.netPnL || 0) >= 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'}
                  />
                ))}
              </Bar>
              <Area
                type="monotone"
                dataKey="cumulativePnL"
                baseValue={0}
                stroke="#10B981"
                strokeWidth={2.6}
                fill="url(#analyticsEquityGradient)"
                dot={(props) => {
                  const { cx, cy, index, payload } = props;
                  if (index !== visibleChartData.length - 1 || cx == null || cy == null) return null;
                  const label = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(payload?.cumulativePnL || 0);
                  return (
                    <g key={`end-dot-${index}`}>
                      <circle cx={cx} cy={cy} r={8} fill="#10B981" fillOpacity={0.18} />
                      <circle cx={cx} cy={cy} r={4} fill="#10B981" stroke="var(--card)" strokeWidth={1.5} />
                      <rect x={Math.max(4, cx - 44)} y={Math.max(2, cy - 26)} width="56" height="18" rx="9" fill="#18181B" />
                      <text x={Math.max(32, cx - 16)} y={Math.max(14, cy - 14)} textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                        {label}
                      </text>
                    </g>
                  );
                }}
                isAnimationActive={true}
                animationDuration={750}
                animationEasing="ease-out"
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <Activity className="w-7 h-7 text-muted-foreground mb-2 opacity-40" />
            <p className="text-sm font-semibold text-foreground">No Trades to Chart Yet</p>
          </div>
        )}
      </div>

      {/* 4 Tactile Bento Stat Mini-Tiles with Inline Pills */}
      <footer className="relative grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] px-3 py-2.5 flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] uppercase truncate">Win Rate</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums shrink-0">
              {activeMetrics.winningTrades}W
            </span>
          </div>
          <span className="text-[15px] font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums">
            {activeMetrics.winRate.toFixed(1)}%
          </span>
        </div>
        <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] px-3 py-2.5 flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] uppercase truncate">Expectancy</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums shrink-0">
              {activeMetrics.expectancy >= 0 ? 'Edge ↗' : 'Drag ↘'}
            </span>
          </div>
          <span className={`text-[15px] font-semibold tabular-nums truncate ${activeMetrics.expectancy >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
            {formatCurrency(activeMetrics.expectancy)}
          </span>
        </div>
        <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] px-3 py-2.5 flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] uppercase truncate">Profit Factor</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-white dark:bg-[#18181B] text-[#5C5C58] dark:text-[#A1A1AA] border border-[#D6D6D0] dark:border-[#27272A] tabular-nums shrink-0">
              Edge
            </span>
          </div>
          <span className="text-[15px] font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums">
            {activeMetrics.profitFactor === Infinity ? '∞' : activeMetrics.profitFactor ? activeMetrics.profitFactor.toFixed(2) : '—'}
          </span>
        </div>
        <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] px-3 py-2.5 flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] uppercase truncate">Recovery</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums shrink-0">
              {activeMetrics.totalTrades}t
            </span>
          </div>
          <span className="text-[15px] font-semibold text-[#047857] dark:text-profit tabular-nums">
            {activeMetrics.maxDrawdown > 0 ? `${(activeMetrics.netPnL / activeMetrics.maxDrawdown).toFixed(2)}x` : '—'}
          </span>
        </div>
      </footer>
    </AnalyticsCard>
  );

  return (
    <div className="space-y-6 font-sans animate-fade-in">
      {/* Row 1: Filtered KPI Header & 4-Column KPI Strip */}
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
              className="order-1 w-full lg:w-auto"
              listClassName="max-h-[204px]"
            />
            {headerExtra}
          </>
        }
      />

      {/* Rows 2-6: Cumulative P&L + Long/Short + Drawdown + Strategy Contribution + Sessions + Weekdays + Coins + Duration + Discipline */}
      <AnalyticsInsights
        trades={activeTrades}
        strategyLeaderboard={strategyLeaderboard}
        cumulativeCard={cumulativeCard}
        isLoading={isLoading}
      />

      {/* Row 7: Strategy Leaderboard 3-Column Card Grid */}
      {isLoading ? (
        <TableCardSkeleton rows={3} />
      ) : (
        <AnalyticsCard aria-label="Strategy Edge and Drawdown Leaderboard">
          <AnalyticsCardHeader
            icon={Trophy}
            title="Strategy Leaderboard"
            subtitle="Ranked comparison of win rates, profit factors, drawdowns, and edge verdicts"
            right={
              <span className="text-[11px] font-mono font-medium text-[#0A0A0A] dark:text-[#F4F4F5] bg-[#F2F2EE] dark:bg-[#222226] px-3 py-1 rounded-full border border-[#D6D6D0] dark:border-[#27272A] tabular-nums whitespace-nowrap">
                {patterns.length} strategies · 15t min
              </span>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {strategyLeaderboard.map((item, idx) => {
              const { pattern, edge } = item;
              const isProfitable = edge.netPnL >= 0;
              const confidencePct = Math.min(100, Math.round((edge.totalTrades / 15) * 100));
              return (
                <div
                  key={pattern.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                    isProfitable
                      ? 'bg-[#F7F7F5] dark:bg-[#141416] border-[#D6D6D0] dark:border-[#27272A]'
                      : 'bg-[#FEF2F2]/40 dark:bg-[#450A0A]/25 border-loss/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[11px] font-semibold w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${
                          isProfitable
                            ? 'bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0]'
                            : 'bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white dark:bg-[#18181B] text-[#5C5C58] dark:text-[#A1A1AA] truncate">
                        {pattern.category} · {pattern.timeframe}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                        isProfitable
                          ? 'bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0]'
                          : 'bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]'
                      }`}
                    >
                      {edge.passCount}W / {edge.failCount}L
                    </span>
                  </div>

                  <div>
                    <h4 className="font-semibold text-[15px] text-[#0A0A0A] dark:text-[#F4F4F5] truncate">{pattern.name}</h4>
                    <p className={`text-[22px] leading-[28px] font-semibold tabular-nums mt-0.5 ${isProfitable ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                      {formatCurrency(edge.netPnL)}
                    </p>
                  </div>

                  <div className={`space-y-2.5 pt-2.5 border-t ${isProfitable ? 'border-[#D6D6D0] dark:border-[#27272A]' : 'border-loss/15'}`}>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="block text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA]">Win Rate</span>
                        <span className="font-mono text-[13px] font-medium text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums">
                          {edge.winRate.toFixed(1)}%
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA]">PF / Max DD</span>
                        <span className="font-mono text-[13px] font-medium text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums">
                          {edge.profitFactor !== null
                            ? edge.profitFactor === Infinity
                              ? '∞'
                              : edge.profitFactor.toFixed(2)
                            : '—'}{' '}
                          / <span className="text-[#B91C1C] dark:text-loss">{formatCurrency(-Math.abs(edge.maxDrawdown))}</span>
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#5C5C58] dark:text-[#A1A1AA] font-mono">
                        <span>Sample Confidence</span>
                        <span>{edge.totalTrades} / 15 trades</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#E8E8E4] dark:bg-[#2C2C31] overflow-hidden">
                        <div className={`h-full rounded-full transition-all duration-500 ${isProfitable ? 'bg-profit' : 'bg-loss'}`} style={{ width: `${confidencePct}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </AnalyticsCard>
      )}
    </div>
  );
}
