import React, { useMemo, useRef, useState, useEffect } from 'react';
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
import {
  TrendingDown,
  ArrowLeftRight,
  Clock,
  Globe,
  Coins,
  Receipt,
  CalendarDays,
  AlertOctagon,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { ChartCardSkeleton, CardGridSkeleton } from '@/components/ui/Skeleton';
import { tradeJournalService } from '@/services/tradeJournalService';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { formatCurrency, formatDate, formatNumber } from '@/utils/formatters';

const WEEKDAYS = [
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
  { day: 6, label: 'Saturday' },
  { day: 0, label: 'Sunday' },
];

const SESSION_META = [
  { key: 'ASIA', label: 'Asia (00–07 UTC)' },
  { key: 'LONDON', label: 'London (07–12 UTC)' },
  { key: 'LONDON_NY_OVERLAP', label: 'Overlap (12–16 UTC)' },
  { key: 'NEW_YORK', label: 'New York (16–21 UTC)' },
  { key: 'ASIA_LATE', label: 'Late NY (21–24 UTC)' },
  { key: 'WEEKEND', label: 'Weekend' },
];

function detectSession(ms) {
  const ts = Number(ms);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getUTCDay();
  if (day === 0 || day === 6) return 'WEEKEND';
  const hr = d.getUTCHours();
  if (hr < 7) return 'ASIA';
  if (hr < 12) return 'LONDON';
  if (hr < 16) return 'LONDON_NY_OVERLAP';
  if (hr < 21) return 'NEW_YORK';
  return 'ASIA_LATE';
}

const DURATION_BUCKETS = [
  { key: 'UNDER_15M', label: '< 15 min', maxMs: 15 * 60 * 1000 },
  { key: '15M_1H', label: '15m – 1h', maxMs: 60 * 60 * 1000 },
  { key: '1H_4H', label: '1h – 4h', maxMs: 4 * 60 * 60 * 1000 },
  { key: 'OVER_4H', label: '4h+', maxMs: Infinity },
];

export function AnalyticsInsights({ trades = [], isLoading = false }) {
  const [journals, setJournals] = useState([]);
  const coinTableRef = useRef(null);

  const scrollCoinTable = () => {
    const el = coinTableRef.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 16;
    el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + 200, behavior: 'smooth' });
  };

  useEffect(() => {
    tradeJournalService
      .getAll()
      .then((rows) => {
        if (Array.isArray(rows)) setJournals(rows);
      })
      .catch(() => {});
  }, []);

  const analytics = useMemo(() => {
    const sorted = [...trades].sort((a, b) => {
      const dateDiff = new Date(a.dateClosed) - new Date(b.dateClosed);
      if (dateDiff !== 0) return dateDiff;
      const timeA = Number(a.closedTime || (a.createdAt ? new Date(a.createdAt).getTime() : 0));
      const timeB = Number(b.closedTime || (b.createdAt ? new Date(b.createdAt).getTime() : 0));
      return timeA - timeB;
    });

    let running = 0;
    let peak = 0;
    let maxDrawdown = 0;
    let curWinStreak = 0;
    let maxWinStreak = 0;
    let curLossStreak = 0;
    let maxLossStreak = 0;
    let totalFees = 0;
    let netTotal = 0;

    const drawdownData = sorted.map((t, idx) => {
      const pnl = Number(t.netPnL) || 0;
      const fee = Math.abs(Number(t.fees ?? t.fee ?? 0) || 0);
      totalFees += fee;
      netTotal += pnl;
      running += pnl;
      if (running > peak) peak = running;
      const dd = running - peak; // <= 0
      if (Math.abs(dd) > maxDrawdown) maxDrawdown = Math.abs(dd);

      if (pnl > 0) {
        curWinStreak++;
        curLossStreak = 0;
        if (curWinStreak > maxWinStreak) maxWinStreak = curWinStreak;
      } else if (pnl < 0) {
        curLossStreak++;
        curWinStreak = 0;
        if (curLossStreak > maxLossStreak) maxLossStreak = curLossStreak;
      } else {
        curWinStreak = 0;
        curLossStreak = 0;
      }

      return {
        index: idx + 1,
        date: formatDate(t.dateClosed, 'MMM dd'),
        symbol: t.symbol,
        drawdown: Number(dd.toFixed(2)),
      };
    });

    // Long vs Short
    const longs = trades.filter((t) => String(t.direction || t.side || '').toUpperCase() !== 'SHORT');
    const shorts = trades.filter((t) => String(t.direction || t.side || '').toUpperCase() === 'SHORT');
    const longMetrics = calculatePerformanceMetrics(longs);
    const shortMetrics = calculatePerformanceMetrics(shorts);

    // Session breakdown
    const sessionBuckets = new Map(SESSION_META.map((s) => [s.key, []]));
    for (const t of trades) {
      const key = detectSession(t.openTime || t.closedTime);
      if (key && sessionBuckets.has(key)) {
        sessionBuckets.get(key).push(t);
      }
    }
    const sessionRows = SESSION_META.map((s) => {
      const list = sessionBuckets.get(s.key) || [];
      const m = calculatePerformanceMetrics(list);
      return { ...s, ...m };
    }).filter((r) => r.totalTrades > 0);

    // Holding duration breakdown
    const durationMap = new Map(DURATION_BUCKETS.map((b) => [b.key, []]));
    for (const t of trades) {
      const openMs = Number(t.openTime || 0);
      const closedMs = Number(t.closedTime || 0);
      if (!openMs || !closedMs || closedMs <= openMs) continue;
      const diff = closedMs - openMs;
      const bucket = DURATION_BUCKETS.find((b) => diff <= b.maxMs) || DURATION_BUCKETS[3];
      durationMap.get(bucket.key).push(t);
    }
    const durationRows = DURATION_BUCKETS.map((b) => {
      const list = durationMap.get(b.key) || [];
      const m = calculatePerformanceMetrics(list);
      return { ...b, ...m };
    }).filter((r) => r.totalTrades > 0);

    // Coin / Symbol breakdown
    const coinMap = new Map();
    for (const t of trades) {
      const sym = String(t.symbol || 'UNKNOWN').toUpperCase();
      if (!coinMap.has(sym)) coinMap.set(sym, []);
      coinMap.get(sym).push(t);
    }
    const coinRows = Array.from(coinMap.entries())
      .map(([symbol, list]) => {
        const m = calculatePerformanceMetrics(list);
        const fees = list.reduce((s, item) => s + Math.abs(Number(item.fees ?? item.fee ?? 0) || 0), 0);
        return { symbol, fees, ...m };
      })
      .sort((a, b) => b.netPnL - a.netPnL);

    // Day-of-Week (Mon-Sun)
    const weekdayMap = new Map(WEEKDAYS.map((w) => [w.day, []]));
    for (const t of trades) {
      if (!t.dateClosed) continue;
      const d = new Date(`${t.dateClosed}T12:00:00Z`);
      if (Number.isNaN(d.getTime())) continue;
      const dow = d.getUTCDay();
      if (weekdayMap.has(dow)) weekdayMap.get(dow).push(t);
    }
    const weekdayRows = WEEKDAYS.map((w) => {
      const list = weekdayMap.get(w.day) || [];
      const m = calculatePerformanceMetrics(list);
      return { ...w, ...m };
    }).filter((r) => r.totalTrades > 0);

    // Mistake Tags & Plan Discipline Cost
    const journalByTradeKey = new Map();
    for (const j of journals) {
      if (j.tradeId) journalByTradeKey.set(String(j.tradeId), j);
      if (j.bybitOrderId) journalByTradeKey.set(String(j.bybitOrderId), j);
      if (j.orderKey) {
        journalByTradeKey.set(String(j.orderKey), j);
        if (String(j.orderKey).startsWith('TRADE:')) {
          journalByTradeKey.set(String(j.orderKey).slice(6), j);
        }
      }
    }
    const mistakeMap = new Map();
    const followedTrades = [];
    const brokePlanTrades = [];
    for (const t of trades) {
      const j = journalByTradeKey.get(String(t.id)) || journalByTradeKey.get(`TRADE:${t.id}`);
      if (!j) continue;
      if (j.followedPlan === true) followedTrades.push(t);
      if (j.followedPlan === false) brokePlanTrades.push(t);
      if (Array.isArray(j.mistakeTags)) {
        for (const tag of j.mistakeTags) {
          if (!mistakeMap.has(tag)) mistakeMap.set(tag, []);
          mistakeMap.get(tag).push(t);
        }
      }
    }
    const mistakeRows = Array.from(mistakeMap.entries())
      .map(([tag, list]) => {
        const m = calculatePerformanceMetrics(list);
        return { tag, ...m };
      })
      .sort((a, b) => a.netPnL - b.netPnL);

    const followedMetrics = calculatePerformanceMetrics(followedTrades);
    const brokePlanMetrics = calculatePerformanceMetrics(brokePlanTrades);

    return {
      drawdownData,
      maxDrawdown,
      maxWinStreak,
      maxLossStreak,
      totalFees,
      grossPnL: netTotal + totalFees,
      netTotal,
      longMetrics,
      shortMetrics,
      sessionRows,
      durationRows,
      coinRows,
      weekdayRows,
      mistakeRows,
      followedMetrics,
      brokePlanMetrics,
    };
  }, [trades, journals]);

  if (isLoading) {
    return (
      <div className="space-y-8">
        <ChartCardSkeleton />
        <CardGridSkeleton cols={2} count={4} cardHeight="min-h-[250px]" />
      </div>
    );
  }

  return (
    <div className="space-y-8 font-sans">
      {/* 1. Drawdown Curve & Fee / Streak Strip */}
      <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-loss-surface text-on-loss-surface flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                Underwater Drawdown &amp; Fee Drag
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Peak-to-trough equity pullbacks, win/loss streaks, and exchange fee impact
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-loss-surface text-on-loss-surface tabular-nums">
              Max DD: <AnimatedNumber value={-analytics.maxDrawdown} formatter={formatCurrency} duration={550} />
            </span>
            <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-profit-surface text-on-profit-surface tabular-nums">
              Win Streak: {analytics.maxWinStreak}
            </span>
            <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-muted text-foreground tabular-nums">
              Loss Streak: {analytics.maxLossStreak}
            </span>
          </div>
        </div>

        {/* Fee Drag 3-Tile Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-lg border border-border bg-surface-low p-3 sm:p-3.5 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase block truncate">Gross P&amp;L</span>
              <div className={`text-sm sm:text-base font-mono font-semibold tabular-nums mt-0.5 whitespace-nowrap ${analytics.grossPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                <AnimatedNumber value={analytics.grossPnL} formatter={formatCurrency} duration={550} />
              </div>
            </div>
            <Receipt className="w-4 h-4 text-muted-foreground shrink-0 hidden sm:block" aria-hidden="true" />
          </div>
          <div className="rounded-lg border border-border bg-surface-low p-3 sm:p-3.5 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase block truncate">Total Fees</span>
              <div className="text-sm sm:text-base font-mono font-semibold text-loss-text tabular-nums mt-0.5 whitespace-nowrap">
                <AnimatedNumber value={-analytics.totalFees} formatter={formatCurrency} duration={550} />
              </div>
            </div>
            <span className="font-mono text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground tabular-nums shrink-0 hidden sm:inline">
              {trades.length}t
            </span>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-border bg-surface-low p-3 sm:p-3.5 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase block truncate">Net P&amp;L (After Fees)</span>
              <div className={`text-sm sm:text-base font-mono font-semibold tabular-nums mt-0.5 whitespace-nowrap ${analytics.netTotal >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                <AnimatedNumber value={analytics.netTotal} formatter={formatCurrency} duration={550} />
              </div>
            </div>
            <Badge variant={analytics.netTotal >= 0 ? 'profit' : 'loss'}>
              {analytics.netTotal >= 0 ? 'Net Positive' : 'Net Negative'}
            </Badge>
          </div>
        </div>

        <div className="h-52 sm:h-56 w-full rounded-lg bg-surface-low border border-border p-3 sm:p-4 touch-pan-y">
          {analytics.drawdownData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.drawdownData} margin={{ top: 12, right: 12, left: 0, bottom: 10 }}>
                <defs>
                  <linearGradient id="drawdownGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.05} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0.28} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" minTickGap={24} tickMargin={8} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
                <YAxis
                  width={56}
                  padding={{ top: 10, bottom: 14 }}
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
                      const d = payload[0].payload;
                      return (
                        <div className="bg-popover p-3 rounded-md text-xs space-y-1 font-sans border border-border text-popover-foreground shadow-popover">
                          <p className="font-semibold text-foreground">Trade #{d.index} · {d.date} ({d.symbol})</p>
                          <p className="text-loss-text font-mono tabular-nums font-semibold">
                            Drawdown: {formatCurrency(d.drawdown)}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Area
                  type="monotone"
                  dataKey="drawdown"
                  baseValue={0}
                  stroke="#EF4444"
                  strokeWidth={2}
                  fill="url(#drawdownGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
              No drawdown data for the selected filters
            </div>
          )}
        </div>
      </div>

      {/* 2. LONG vs SHORT Split + Session Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* LONG vs SHORT */}
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card flex flex-col justify-between">
          <div className="flex items-center gap-2.5 sm:gap-3 pb-4 border-b border-border min-w-0">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                Long vs Short Edge
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Directional win rate, net P&amp;L, and profit factor split
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 flex-1">
            {[
              { title: 'LONG', variant: 'profit', m: analytics.longMetrics },
              { title: 'SHORT', variant: 'loss', m: analytics.shortMetrics },
            ].map(({ title, variant, m }) => (
              <div key={title} className="rounded-lg border border-border bg-surface-low p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <Badge variant={variant}>{title}</Badge>
                  <span className="font-mono text-[10px] sm:text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {m.totalTrades}t
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase block whitespace-nowrap">Net P&amp;L</span>
                  <div className={`text-[15px] sm:text-xl font-mono font-bold tabular-nums mt-0.5 whitespace-nowrap ${m.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                    {formatCurrency(m.netPnL)}
                  </div>
                </div>
                <div className="pt-2 sm:pt-2.5 border-t border-border grid grid-cols-2 gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
                  <div className="min-w-0">
                    <span className="text-muted-foreground block text-[10px] sm:text-[11px] whitespace-nowrap">Win Rate</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums whitespace-nowrap">
                      {m.winRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-muted-foreground block text-[10px] sm:text-[11px] whitespace-nowrap">PF</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums whitespace-nowrap">
                      {m.profitFactor === Infinity ? '∞' : m.profitFactor ? formatNumber(m.profitFactor) : '—'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Session Performance */}
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex items-center gap-2.5 sm:gap-3 pb-4 border-b border-border min-w-0">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                Session Performance
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Performance grouped by UTC trading session (based on trade open time)
              </p>
            </div>
          </div>

          {analytics.sessionRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No session timestamp data available for the selected filters.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.sessionRows.map((row) => (
                <div
                  key={row.key}
                  className="rounded-lg border border-border bg-surface-low px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground truncate">{row.label}</div>
                    <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                      {row.totalTrades} trades · {row.winRate.toFixed(1)}% win rate
                    </div>
                  </div>
                  <span className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${row.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                    {formatCurrency(row.netPnL)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Holding Duration + Coin / Symbol Leaderboard */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* Holding Duration */}
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex items-center gap-2.5 sm:gap-3 pb-4 border-b border-border min-w-0">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                Holding Duration Edge
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                How trade duration (open → close) impacts your win rate &amp; net P&amp;L
              </p>
            </div>
          </div>

          {analytics.durationRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              Duration breakdown requires both open and close timestamps.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.durationRows.map((row) => (
                <div
                  key={row.key}
                  className="rounded-lg border border-border bg-surface-low px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-foreground">{row.label}</div>
                    <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                      {row.totalTrades} trades · {row.winningTrades}W / {row.losingTrades}L ({row.winRate.toFixed(0)}%)
                    </div>
                  </div>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${row.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                    {formatCurrency(row.netPnL)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Coin / Symbol Leaderboard */}
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-border">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Coins className="w-4 h-4 text-foreground" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                  Coin Performance Leaderboard
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  Pairs ranked by net P&amp;L after fees
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 w-full sm:w-auto sm:ml-auto shrink-0">
              <span className="text-xs font-mono text-muted-foreground bg-surface-low px-2.5 py-1 rounded-full border border-border whitespace-nowrap">
                {analytics.coinRows.length} pairs
              </span>
              {analytics.coinRows.length > 0 && (
                <button
                  type="button"
                  onClick={scrollCoinTable}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer sm:hidden"
                  title="Scroll table horizontally"
                >
                  <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                  <span>Scroll table</span>
                </button>
              )}
            </div>
          </div>

          {analytics.coinRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No coin trades found for the selected filters.
            </p>
          ) : (
            <div ref={coinTableRef} className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-left border-collapse text-xs font-sans">
                <thead className="sticky top-0 bg-surface-low text-muted-foreground uppercase text-[11px] tracking-wider border-b border-border">
                  <tr>
                    <th className="py-2.5 px-3">Coin</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win Rate</th>
                    <th className="py-2.5 px-3 text-right">Fees</th>
                    <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {analytics.coinRows.map((row) => (
                    <tr key={row.symbol} className="hover:bg-surface-low transition-colors">
                      <td className="py-2.5 px-3 font-semibold text-foreground">{row.symbol}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted-foreground">
                        {row.totalTrades}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-foreground">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-loss-text">
                        ${row.fees.toFixed(2)}
                      </td>
                      <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${row.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                        {formatCurrency(row.netPnL)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 4. Day-of-Week Edge + Mistake Tag & Discipline Cost */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* Day-of-Week (Mon-Sun) */}
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex items-center gap-2.5 sm:gap-3 pb-4 border-b border-border min-w-0">
            <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                Day-of-Week Edge (Mon–Sun)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Which weekdays generate your best win rate and net P&amp;L
              </p>
            </div>
          </div>

          {analytics.weekdayRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No weekday trade data available for the selected filters.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.weekdayRows.map((row) => (
                <div
                  key={row.day}
                  className="rounded-lg border border-border bg-surface-low px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-foreground">{row.label}</div>
                    <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                      {row.totalTrades} trades · {row.winRate.toFixed(1)}% win rate
                    </div>
                  </div>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${row.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                    {formatCurrency(row.netPnL)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mistake Cost & Plan Discipline */}
        <div className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card">
          <div className="flex items-center gap-2.5 sm:gap-3 pb-4 border-b border-border min-w-0">
            <div className="w-9 h-9 rounded-full bg-loss-surface text-on-loss-surface flex items-center justify-center shrink-0">
              <AlertOctagon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
                Mistake &amp; Discipline Cost
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Rule adherence P&amp;L split and costliest behavioral tags
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-surface-low p-3">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">Followed Plan</span>
              <div className={`text-base font-mono font-semibold tabular-nums mt-0.5 ${analytics.followedMetrics.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                {analytics.followedMetrics.totalTrades > 0 ? formatCurrency(analytics.followedMetrics.netPnL) : '—'}
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">
                {analytics.followedMetrics.totalTrades} trades · {analytics.followedMetrics.winRate.toFixed(0)}% WR
              </span>
            </div>
            <div className="rounded-lg border border-border bg-surface-low p-3">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">Broke Plan</span>
              <div className={`text-base font-mono font-semibold tabular-nums mt-0.5 ${analytics.brokePlanMetrics.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                {analytics.brokePlanMetrics.totalTrades > 0 ? formatCurrency(analytics.brokePlanMetrics.netPnL) : '—'}
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">
                {analytics.brokePlanMetrics.totalTrades} trades · {analytics.brokePlanMetrics.winRate.toFixed(0)}% WR
              </span>
            </div>
          </div>

          {analytics.mistakeRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">
              Tag mistakes in Trade Journal to track which habits cost the most.
            </p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {analytics.mistakeRows.map((row) => (
                <div
                  key={row.tag}
                  className="rounded-lg border border-border bg-surface-low px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant="loss">{row.tag}</Badge>
                    <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                      {row.totalTrades}x ({row.winRate.toFixed(0)}% WR)
                    </span>
                  </div>
                  <span className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${row.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                    {formatCurrency(row.netPnL)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
