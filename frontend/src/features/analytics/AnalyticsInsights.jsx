import React, { useMemo, useState, useEffect } from 'react';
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
  CalendarDays,
  AlertOctagon,
  Layers,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { AnalyticsCard, AnalyticsCardHeader } from '@/components/ui/KpiCards';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { motion } from 'framer-motion';
import { ChartCardSkeleton, CardGridSkeleton } from '@/components/ui/Skeleton';
import { tradeJournalService } from '@/services/tradeJournalService';
import { calculatePerformanceMetrics } from '@/utils/calculations';
import { formatCurrency, formatDate, formatNumber } from '@/utils/formatters';

const WEEKDAYS = [
  { day: 1, label: 'Monday', short: 'Mon' },
  { day: 2, label: 'Tuesday', short: 'Tue' },
  { day: 3, label: 'Wednesday', short: 'Wed' },
  { day: 4, label: 'Thursday', short: 'Thu' },
  { day: 5, label: 'Friday', short: 'Fri' },
  { day: 6, label: 'Saturday', short: 'Sat' },
  { day: 0, label: 'Sunday', short: 'Sun' },
];

const SESSION_META = [
  { key: 'ASIA', label: 'Asia (00–07)', short: 'Asia' },
  { key: 'LONDON', label: 'London (07–12)', short: 'London' },
  { key: 'LONDON_NY_OVERLAP', label: 'Overlap 12–16', short: 'Overlap' },
  { key: 'NEW_YORK', label: 'NY (16–21)', short: 'NY' },
  { key: 'ASIA_LATE', label: 'Late NY (21–24)', short: 'Late NY' },
  { key: 'WEEKEND', label: 'Weekend', short: 'Weekend' },
];

const DURATION_BUCKETS = [
  { key: 'UNDER_15M', label: '< 15m', maxMs: 15 * 60 * 1000 },
  { key: '15M_1H', label: '15m – 1h', maxMs: 60 * 60 * 1000 },
  { key: '1H_4H', label: '1h – 4h', maxMs: 4 * 60 * 60 * 1000 },
  { key: 'OVER_4H', label: '4h+', maxMs: Infinity },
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

function formatCompactMoney(val) {
  const n = Number(val) || 0;
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
  return `${sign}$${abs.toFixed(0)}`;
}

function WinRateRing({ winRate = 0, isPositive = true, size = 56 }) {
  const pct = Math.min(100, Math.max(0, Number(winRate) || 0));
  const r = 17;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (pct / 100) * circ;
  const isCompact = size <= 48;
  const displayPct = isCompact || pct >= 100 || Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1);
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeDasharray="0.01 8.9"
          strokeLinecap="round"
          className="text-[#5C5C58]/35 dark:text-[#A1A1AA]/35"
        />
        <motion.circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          whileInView={{ strokeDashoffset: dashOffset }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className={isPositive ? 'text-profit' : 'text-loss'}
        />
      </svg>
      <span
        className={`absolute font-mono font-semibold leading-none tracking-tighter text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums ${
          isCompact ? 'text-[8.5px]' : 'text-[9.5px]'
        }`}
      >
        {displayPct}%
      </span>
    </div>
  );
}

export function AnalyticsInsights({
  trades = [],
  strategyLeaderboard = [],
  cumulativeCard = null,
  isLoading = false,
}) {
  const [journals, setJournals] = useState([]);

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
    let currentDrawdown = 0;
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
      const dd = running - peak;
      currentDrawdown = dd;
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

    // Session breakdown sorted by netPnL desc for featured cards
    const sessionBuckets = new Map(SESSION_META.map((s) => [s.key, []]));
    for (const t of trades) {
      const key = detectSession(t.openTime || t.closedTime);
      if (key && sessionBuckets.has(key)) {
        sessionBuckets.get(key).push(t);
      }
    }
    const sessionRows = SESSION_META.map((s) => {
      const list = sessionBuckets.get(s.key) || [];
      return { ...s, ...calculatePerformanceMetrics(list) };
    })
      .filter((r) => r.totalTrades > 0)
      .sort((a, b) => b.netPnL - a.netPnL);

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
      return { ...b, ...calculatePerformanceMetrics(list) };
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
      return { ...w, ...calculatePerformanceMetrics(list) };
    });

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
      .map(([tag, list]) => ({ tag, ...calculatePerformanceMetrics(list) }))
      .sort((a, b) => a.netPnL - b.netPnL);

    const followedMetrics = calculatePerformanceMetrics(followedTrades);
    const brokePlanMetrics = calculatePerformanceMetrics(brokePlanTrades);

    return {
      drawdownData,
      maxDrawdown,
      currentDrawdown,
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

  const grossBase = Math.max(1, Math.abs(analytics.grossPnL));
  const feePct = Math.min(100, (analytics.totalFees / grossBase) * 100);
  const keptPct = Math.max(0, Math.min(100, (analytics.netTotal / grossBase) * 100));

  const dirTotal = analytics.longMetrics.totalTrades + analytics.shortMetrics.totalTrades;
  const longPct = dirTotal > 0 ? Math.round((analytics.longMetrics.totalTrades / dirTotal) * 100) : 50;
  const shortPct = dirTotal > 0 ? 100 - longPct : 50;
  const wrDiff = analytics.longMetrics.winRate - analytics.shortMetrics.winRate;

  const bestSession = analytics.sessionRows[0] || null;
  const highestWrSession = [...analytics.sessionRows].sort((a, b) => b.winRate - a.winRate)[0] || null;
  const worstSession = [...analytics.sessionRows].sort((a, b) => a.netPnL - b.netPnL)[0] || null;

  const activeWeekdays = analytics.weekdayRows.filter((w) => w.totalTrades > 0);
  const maxWeekdayAbs = Math.max(1, ...activeWeekdays.map((w) => Math.abs(w.netPnL)));
  const peakWeekday = [...activeWeekdays].sort((a, b) => b.netPnL - a.netPnL)[0] || null;
  const bestWrWeekday = [...activeWeekdays].sort((a, b) => b.winRate - a.winRate)[0] || null;
  const worstWeekday = [...activeWeekdays].sort((a, b) => a.netPnL - b.netPnL)[0] || null;

  const profitableCoins = analytics.coinRows.filter((c) => c.netPnL > 0).length;
  const bestDuration = [...analytics.durationRows].sort((a, b) => b.netPnL - a.netPnL)[0] || null;
  const maxDurationAbs = Math.max(1, ...analytics.durationRows.map((d) => Math.abs(d.netPnL)));

  const planTotal = analytics.followedMetrics.totalTrades + analytics.brokePlanMetrics.totalTrades;
  const onPlanPct =
    planTotal > 0 ? Math.round((analytics.followedMetrics.totalTrades / planTotal) * 100) : 100;

  const taggedTradesCount = trades.filter((t) => Boolean(t.patternId)).length;
  const taggedNetPnL = strategyLeaderboard.reduce((sum, item) => sum + (item.netPnL || 0), 0);

  const DEFAULT_MISTAKE_TAGS = ['FOMO Entry', 'Revenge Trade', 'Oversized Risk', 'Early Exit'];
  const mistakeByTag = new Map(analytics.mistakeRows.map((r) => [r.tag, r]));
  const displayMistakeTags = [
    ...DEFAULT_MISTAKE_TAGS.map((tag) => mistakeByTag.get(tag) || { tag, totalTrades: 0, netPnL: 0, winRate: 0 }),
    ...analytics.mistakeRows.filter((r) => !DEFAULT_MISTAKE_TAGS.includes(r.tag)),
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Row 2: Cumulative P&L (8 cols) + Long vs Short (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {cumulativeCard && <div className="lg:col-span-8 flex flex-col min-w-0">{cumulativeCard}</div>}

        {/* Long vs Short */}
        <AnalyticsCard
          aria-label="Long vs Short Edge"
          className={`${cumulativeCard ? 'lg:col-span-4' : 'lg:col-span-12'}`}
        >
          <AnalyticsCardHeader
            icon={ArrowLeftRight}
            title="Long vs Short"
            subtitle="Directional P&L, win rate & profit factor"
            right={
              <span className="font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums">
                {longPct}% Long
              </span>
            }
          />

          <div className="space-y-3 flex-1 flex flex-col justify-center">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1 h-2.5 w-full rounded-full overflow-hidden" aria-hidden="true">
                <span className="h-full rounded-l-full bg-profit transition-all duration-500" style={{ width: `${longPct}%` }} />
                <span className="h-full rounded-r-full bg-[#0A0A0A]/60 dark:bg-[#F4F4F5]/60 transition-all duration-500" style={{ width: `${shortPct}%` }} />
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">
                <span>Long: {longPct}%</span>
                <span>Short: {shortPct}%</span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5 sm:gap-3">
              {[
                { title: 'LONG', m: analytics.longMetrics, isLong: true },
                { title: 'SHORT', m: analytics.shortMetrics, isLong: false },
              ].map(({ title, m, isLong }) => (
                <div
                  key={title}
                  className="rounded-xl border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416] p-3 sm:p-3.5 flex flex-col lg:flex-row items-center lg:justify-between gap-2 lg:gap-3 min-w-0"
                >
                  <div className="w-full lg:w-auto min-w-0 flex flex-col items-center lg:items-start space-y-1.5 lg:space-y-1">
                    <div className="flex items-center justify-between w-full lg:w-auto lg:justify-start gap-2">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                          isLong
                            ? 'bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0]'
                            : 'bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]'
                        }`}
                      >
                        {title}
                      </span>
                      <span className="font-mono text-[11px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">{m.totalTrades}t</span>
                    </div>
                    <div className="lg:hidden py-0.5">
                      <WinRateRing winRate={m.winRate} isPositive={m.netPnL >= 0} size={48} />
                    </div>
                    <div className={`font-mono text-[15px] sm:text-[18px] font-semibold tabular-nums truncate max-w-full ${m.netPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                      <AnimatedNumber value={m.netPnL} formatter={formatCurrency} duration={550} />
                    </div>
                    <div className="font-mono text-[11px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">
                      PF{' '}
                      <strong className="text-[#0A0A0A] dark:text-[#F4F4F5]">
                        {m.profitFactor === Infinity ? '∞' : m.profitFactor ? formatNumber(m.profitFactor) : '—'}
                      </strong>
                    </div>
                  </div>
                  <div className="hidden lg:block shrink-0">
                    <WinRateRing winRate={m.winRate} isPositive={m.netPnL >= 0} size={58} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <footer className="flex items-center justify-between gap-2 pt-3 border-t border-[#D6D6D0] dark:border-[#27272A] text-xs">
            <span className="text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA]">Directional Advantage</span>
            <span className={`font-mono text-[11px] font-semibold tabular-nums ${wrDiff >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
              {wrDiff >= 0 ? '+' : ''}{wrDiff.toFixed(1)}% Long vs Short
            </span>
          </footer>
        </AnalyticsCard>
      </div>

      {/* Row 3: Drawdown & Fee Drag (7 cols) + Strategy Contribution (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Drawdown & Fee Drag */}
        <AnalyticsCard aria-label="Underwater Drawdown and Fee Drag" className="lg:col-span-7">
          <AnalyticsCardHeader
            icon={TrendingDown}
            iconClassName="bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]"
            title="Drawdown & Fee Drag"
            subtitle="Peak-to-trough pullbacks & exchange fee impact"
            right={
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums">
                  {analytics.maxWinStreak}W Streak
                </span>
                <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA] tabular-nums">
                  {analytics.maxLossStreak}L Streak
                </span>
              </div>
            }
          />

          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] p-2.5 sm:p-3 flex flex-col gap-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] truncate">Gross</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-white dark:bg-[#18181B] text-[#5C5C58] dark:text-[#A1A1AA] border border-[#D6D6D0] dark:border-[#27272A] tabular-nums shrink-0">100%</span>
                </div>
                <span className={`font-mono text-xs sm:text-[18px] font-semibold tabular-nums truncate ${analytics.grossPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                  <AnimatedNumber value={analytics.grossPnL} formatter={formatCurrency} duration={550} />
                </span>
              </div>

              <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] p-2.5 sm:p-3 flex flex-col gap-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] truncate">Fees</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA] tabular-nums shrink-0">{feePct.toFixed(1)}%</span>
                </div>
                <span className="font-mono text-xs sm:text-[18px] font-semibold text-[#B91C1C] dark:text-loss tabular-nums truncate">
                  <AnimatedNumber value={-analytics.totalFees} formatter={formatCurrency} duration={550} />
                </span>
              </div>

              <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#141416] p-2.5 sm:p-3 flex flex-col gap-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] truncate">Net Kept</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] tabular-nums shrink-0">{keptPct.toFixed(1)}%</span>
                </div>
                <span className="font-mono text-xs sm:text-[18px] font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums truncate">
                  <AnimatedNumber value={analytics.netTotal} formatter={formatCurrency} duration={550} />
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 h-2.5 w-full rounded-full overflow-hidden bg-[#F2F2EE] dark:bg-[#222226]" aria-hidden="true">
              <span className="h-full rounded-l-full bg-profit transition-all duration-500" style={{ width: `${keptPct}%` }} />
              <span className="h-full rounded-r-full bg-loss/85 transition-all duration-500" style={{ width: `${feePct}%` }} />
            </div>
          </div>

          <div className="h-44 sm:h-48 w-full touch-pan-y">
            {analytics.drawdownData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.drawdownData} margin={{ top: 12, right: 10, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="drawdownGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EF4444" stopOpacity={0.04} />
                      <stop offset="100%" stopColor="#EF4444" stopOpacity={0.26} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" stroke="var(--border)" strokeOpacity={0.65} vertical={false} />
                  <XAxis dataKey="date" minTickGap={24} tickMargin={6} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} />
                  <YAxis
                    width={48}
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
                  {analytics.maxDrawdown > 0 && (
                    <ReferenceLine
                      y={-analytics.maxDrawdown}
                      stroke="#EF4444"
                      strokeOpacity={0.35}
                      strokeDasharray="3 3"
                      label={{
                        value: `Max ${formatCurrency(-analytics.maxDrawdown)}`,
                        position: 'insideBottomRight',
                        fill: '#B91C1C',
                        fontSize: 9,
                        fontWeight: 600,
                      }}
                    />
                  )}
                  <Area type="monotone" dataKey="drawdown" baseValue={0} stroke="#EF4444" strokeWidth={2.2} fill="url(#drawdownGradient)" isAnimationActive={true} animationDuration={700} animationEasing="ease-out" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                No drawdown data for the selected filters
              </div>
            )}
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 text-xs pt-3 border-t border-[#D6D6D0] dark:border-[#27272A]">
            <span className="font-mono text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">Max DD: {formatCurrency(-analytics.maxDrawdown)}</span>
            <span className={`font-mono font-semibold px-2.5 py-0.5 rounded-full tabular-nums ${analytics.currentDrawdown === 0 ? 'bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0]' : 'bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]'}`}>
              Current DD: {analytics.currentDrawdown === 0 ? '$0.00 (At ATH)' : formatCurrency(analytics.currentDrawdown)}
            </span>
          </footer>
        </AnalyticsCard>

        {/* Strategy Contribution */}
        <AnalyticsCard aria-label="Strategy Contribution" className="lg:col-span-5">
          <AnalyticsCardHeader
            icon={Layers}
            title="Strategy Contribution"
            subtitle="Realized P&L & win-rate weight by setup"
            right={
              <span className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full tabular-nums ${taggedNetPnL >= 0 ? 'bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0]' : 'bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]'}`}>
                {formatCurrency(taggedNetPnL)}
              </span>
            }
          />

          {strategyLeaderboard.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No strategies defined yet.
            </p>
          ) : (
            <div className="space-y-3.5 flex-1">
              {(() => {
                const maxAbsStrat = Math.max(
                  1,
                  ...strategyLeaderboard.map((s) => Math.abs(s.edge.netPnL || 0))
                );
                return strategyLeaderboard.slice(0, 5).map(({ pattern, edge }) => {
                  const isPos = edge.netPnL >= 0;
                  const barPct = Math.max(8, Math.round((Math.abs(edge.netPnL || 0) / maxAbsStrat) * 100));
                  return (
                    <div key={pattern.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isPos ? 'bg-profit' : 'bg-loss'}`} />
                          <span className="text-[14px] font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] truncate">{pattern.name}</span>
                        </div>
                        <span className={`font-mono text-[14px] font-semibold tabular-nums shrink-0 ${isPos ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                          {formatCurrency(edge.netPnL)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F2F2EE] dark:bg-[#222226] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${isPos ? 'bg-profit' : 'bg-loss'}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#5C5C58] dark:text-[#A1A1AA]">
                        <span className="truncate">{pattern.category} · {pattern.timeframe}</span>
                        <span className="shrink-0 tabular-nums">
                          {edge.winRate.toFixed(0)}% WR · {edge.passCount}W/{edge.failCount}L
                        </span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}

          <footer className="flex items-center justify-between gap-2 pt-3 border-t border-[#D6D6D0] dark:border-[#27272A] text-xs">
            <span className="text-[#5C5C58] dark:text-[#A1A1AA]">Tagged Coverage</span>
            <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums">
              {taggedTradesCount} of {trades.length} trades
            </span>
          </footer>
        </AnalyticsCard>
      </div>

      {/* Row 4: Session Performance + Day-of-Week Edge */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* Session Performance */}
        <AnalyticsCard aria-label="Session Performance">
          <AnalyticsCardHeader
            icon={Globe}
            title="Session Performance"
            subtitle="Net P&L and win rate grouped by UTC session"
            right={
              bestSession && (
                <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] whitespace-nowrap">
                  Best: {bestSession.short}
                </span>
              )
            }
          />

          {analytics.sessionRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No session timestamp data available for the selected filters.
            </p>
          ) : (
            <div className="space-y-3 flex-1">
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {analytics.sessionRows.slice(0, 2).map((row) => (
                  <div key={row.key} className="rounded-xl border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416] p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <div className="min-w-0">
                      <span className="font-mono text-[9px] sm:text-[10px] uppercase text-[#5C5C58] dark:text-[#A1A1AA] block truncate">
                        {row.short} · {row.totalTrades}t
                      </span>
                      <div className="text-xs sm:text-sm font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] truncate">{row.label}</div>
                      <div className={`font-mono text-xs sm:text-sm font-semibold tabular-nums mt-0.5 truncate ${row.netPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                        {formatCurrency(row.netPnL)}
                      </div>
                    </div>
                    <WinRateRing winRate={row.winRate} isPositive={row.netPnL >= 0} size={46} />
                  </div>
                ))}
              </div>

              {analytics.sessionRows.length > 2 && (
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {analytics.sessionRows.slice(2).map((row) => {
                    const isNeg = row.netPnL < 0;
                    return (
                      <div
                        key={row.key}
                        className={`rounded-xl border p-2 sm:p-2.5 space-y-1 sm:space-y-1.5 min-w-0 ${
                          isNeg
                            ? 'border-loss/25 bg-[#FEF2F2]/50 dark:bg-[#450A0A]/25'
                            : 'border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
                          <span className="text-[#5C5C58] dark:text-[#A1A1AA] truncate">{row.short}</span>
                          <span className={`font-mono font-semibold shrink-0 ${isNeg ? 'text-[#B91C1C] dark:text-loss' : 'text-[#0A0A0A] dark:text-[#F4F4F5]'}`}>
                            {row.winRate.toFixed(0)}%
                          </span>
                        </div>
                        <div className={`font-mono text-xs sm:text-sm font-semibold tabular-nums truncate ${row.netPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                          {formatCurrency(row.netPnL)}
                        </div>
                        <div className="h-1 w-full rounded-full bg-[#E8E8E4] dark:bg-[#2C2C31] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${row.netPnL >= 0 ? 'bg-profit' : 'bg-loss'}`}
                            style={{ width: `${Math.min(100, Math.max(8, row.winRate))}%` }}
                          />
                        </div>
                        <div className="font-mono text-[9px] sm:text-[10px] text-[#5C5C58] dark:text-[#A1A1AA] truncate">{row.totalTrades} trades</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {highestWrSession && worstSession && (
            <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D6D6D0] dark:border-[#27272A] text-xs text-[#5C5C58] dark:text-[#A1A1AA]">
              <span>Highest WR: {highestWrSession.short} ({highestWrSession.winRate.toFixed(1)}%)</span>
              {worstSession.netPnL < 0 && (
                <span className="font-mono text-[#B91C1C] dark:text-loss font-semibold">
                  Drag: {worstSession.short} {formatCurrency(worstSession.netPnL)}
                </span>
              )}
            </footer>
          )}
        </AnalyticsCard>

        {/* Day-of-Week Edge */}
        <AnalyticsCard aria-label="Day-of-Week Edge">
          <AnalyticsCardHeader
            icon={CalendarDays}
            title="Day-of-Week Edge"
            subtitle="Weekday net P&L distribution around zero baseline"
            right={
              peakWeekday && (
                <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] whitespace-nowrap">
                  Peak: {peakWeekday.short} {formatCompactMoney(peakWeekday.netPnL)}
                </span>
              )
            }
          />

          {activeWeekdays.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No weekday trade data available for the selected filters.
            </p>
          ) : (
            <div className="flex gap-2 pt-2 flex-1 items-stretch">
              <div className="hidden sm:flex flex-col justify-between py-5 text-[9px] font-mono text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums shrink-0 text-right w-9">
                <span>{formatCompactMoney(maxWeekdayAbs)}</span>
                <span>$0</span>
                <span>{formatCompactMoney(-maxWeekdayAbs)}</span>
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 items-center min-w-0">
                {analytics.weekdayRows.map((row) => {
                  const isPos = row.netPnL >= 0;
                  const isPeak = peakWeekday && peakWeekday.day === row.day && row.netPnL > 0;
                  const pct = row.totalTrades > 0 ? Math.max(24, Math.round((Math.abs(row.netPnL) / maxWeekdayAbs) * 100)) : 0;
                  return (
                    <div key={row.day} className="flex flex-col items-center gap-1 min-w-0">
                      <span className="font-mono text-[9px] sm:text-[10px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">
                        {row.totalTrades > 0 ? `${row.winRate.toFixed(0)}%` : '—'}
                      </span>
                      <div className="w-full h-32 sm:h-36 flex flex-col relative">
                        <div className="flex-1 flex flex-col justify-end items-center pb-0.5 border-b border-dashed border-[#D6D6D0] dark:border-[#27272A]">
                          {row.totalTrades > 0 && isPos && (
                            <>
                              {!isPeak && (
                                <span className="font-mono text-[8px] sm:text-[9px] font-semibold text-[#047857] dark:text-profit mb-0.5 px-1 py-0.5 rounded bg-white dark:bg-[#18181B] border border-[#D6D6D0] dark:border-[#27272A] shadow-sm truncate max-w-full">
                                  {formatCompactMoney(row.netPnL)}
                                </span>
                              )}
                              <div
                                className={`w-full rounded-t-xl transition-all duration-300 flex items-start justify-center pt-1.5 ${
                                  isPeak ? 'bg-gradient-to-b from-profit to-[#047857] shadow-sm' : 'bg-hatched-profit'
                                }`}
                                style={{ height: `${pct}%` }}
                                title={`${row.label}: ${formatCurrency(row.netPnL)} (${row.totalTrades}t)`}
                              >
                                {isPeak && (
                                  <span className="font-mono text-[8px] sm:text-[9px] font-bold bg-[#18181B] text-white px-1.5 py-0.5 rounded-full shadow-sm truncate max-w-[92%]">
                                    {formatCompactMoney(row.netPnL)}
                                  </span>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                        <div className="flex-1 flex flex-col justify-start items-center pt-0.5">
                          {row.totalTrades > 0 && !isPos && (
                            <>
                              <div
                                className="w-full rounded-b-xl bg-hatched-loss transition-all duration-300"
                                style={{ height: `${pct}%` }}
                                title={`${row.label}: ${formatCurrency(row.netPnL)} (${row.totalTrades}t)`}
                              />
                              <span className="font-mono text-[8px] sm:text-[9px] font-semibold text-[#B91C1C] dark:text-loss mt-0.5 px-1 py-0.5 rounded bg-white dark:bg-[#18181B] border border-[#D6D6D0] dark:border-[#27272A] shadow-sm truncate max-w-full">
                                {formatCompactMoney(row.netPnL)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className={`text-[10px] sm:text-[11px] ${isPeak ? 'font-bold text-[#0A0A0A] dark:text-[#F4F4F5]' : 'font-medium text-[#5C5C58] dark:text-[#A1A1AA]'}`}>
                        {row.short}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {bestWrWeekday && worstWeekday && (
            <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D6D6D0] dark:border-[#27272A] text-xs text-[#5C5C58] dark:text-[#A1A1AA]">
              <span>Best WR: {bestWrWeekday.short} ({bestWrWeekday.winRate.toFixed(0)}%)</span>
              {worstWeekday.netPnL < 0 && (
                <span className="font-mono text-[#B91C1C] dark:text-loss font-semibold">
                  Worst: {worstWeekday.short} {formatCurrency(worstWeekday.netPnL)}
                </span>
              )}
            </footer>
          )}
        </AnalyticsCard>
      </div>

      {/* Row 5: Coin Leaderboard (Left) + Holding Duration & Mistake/Discipline (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Coin Leaderboard */}
        <AnalyticsCard aria-label="Coin Performance Leaderboard" className="h-full">
          <AnalyticsCardHeader
            icon={Coins}
            title="Coin Leaderboard"
            subtitle="Pairs ranked by net P&L after fees"
            right={
              <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] whitespace-nowrap">
                {profitableCoins}/{analytics.coinRows.length} Profitable
              </span>
            }
          />

          {analytics.coinRows.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No coin trades found for the selected filters.
            </p>
          ) : (
            <div className="space-y-3 flex-1">
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {analytics.coinRows.slice(0, 2).map((row, idx) => (
                  <div key={row.symbol} className="rounded-xl border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416] p-2.5 sm:p-3.5 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] block truncate">
                        #{idx + 1} {row.symbol}
                      </span>
                      <div className={`font-mono text-sm sm:text-base font-semibold tabular-nums mt-0.5 truncate ${row.netPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                        {formatCurrency(row.netPnL)}
                      </div>
                      <div className="font-mono text-[9px] sm:text-[10px] text-[#5C5C58] dark:text-[#A1A1AA] mt-0.5 truncate">
                        {row.totalTrades}t · ${row.fees.toFixed(0)} fee
                      </div>
                    </div>
                    <WinRateRing winRate={row.winRate} isPositive={row.netPnL >= 0} size={46} />
                  </div>
                ))}
              </div>

              {analytics.coinRows.length > 2 && (
                <div className="divide-y divide-[#D6D6D0] dark:divide-[#27272A] rounded-xl border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-[#141416]/60">
                  {analytics.coinRows.slice(2).map((row, idx) => (
                    <div key={row.symbol} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-[#F2F2EE] dark:bg-[#222226] text-[#5C5C58] dark:text-[#A1A1AA] font-mono text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                          {idx + 3}
                        </span>
                        <div className="min-w-0">
                          <span className="font-semibold text-[#0A0A0A] dark:text-[#F4F4F5] block truncate">{row.symbol}</span>
                          <span className="block font-mono text-[10px] text-[#5C5C58] dark:text-[#A1A1AA] truncate">
                            {row.totalTrades}t · {row.winRate.toFixed(1)}% WR · ${row.fees.toFixed(2)} fee
                          </span>
                        </div>
                      </div>
                      <span className={`font-mono font-semibold tabular-nums shrink-0 ${row.netPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                        {formatCurrency(row.netPnL)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {analytics.coinRows.length > 0 && (
            <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D6D6D0] dark:border-[#27272A] text-xs text-[#5C5C58] dark:text-[#A1A1AA]">
              <span>Top Pair: {analytics.coinRows[0].symbol} ({formatCurrency(analytics.coinRows[0].netPnL)})</span>
              <span className="font-mono tabular-nums">Total Fees: ${analytics.totalFees.toFixed(2)}</span>
            </footer>
          )}
        </AnalyticsCard>

        {/* Right Stack: Holding Duration + Mistake & Discipline */}
        <div className="space-y-6">
          {/* Holding Duration */}
          <AnalyticsCard aria-label="Holding Duration Edge">
            <AnalyticsCardHeader
              icon={Clock}
              title="Holding Duration"
              subtitle="Win rate & net P&L by hold time"
              right={
                bestDuration && (
                  <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] whitespace-nowrap">
                    Core: {bestDuration.label}
                  </span>
                )
              }
            />

            {analytics.durationRows.length === 0 ? (
              <p className="text-xs text-muted-foreground py-8 text-center">
                Duration breakdown requires both open and close timestamps.
              </p>
            ) : (
              <div className="grid grid-flow-col auto-cols-fr gap-2 sm:gap-3 items-end pt-2">
                {analytics.durationRows.map((row) => {
                  const isPos = row.netPnL >= 0;
                  const isBest = bestDuration && bestDuration.key === row.key && row.netPnL > 0;
                  const pct = Math.max(24, Math.round((Math.abs(row.netPnL) / maxDurationAbs) * 100));
                  return (
                    <div key={row.key} className="flex flex-col items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[10px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">
                        {row.totalTrades}t · {row.winRate.toFixed(0)}%
                      </span>
                      <div className="w-full h-24 sm:h-28 flex flex-col justify-end items-center">
                        {!isBest && (
                          <span className={`font-mono text-[9px] font-semibold mb-1 px-1.5 py-0.5 rounded bg-white dark:bg-[#18181B] border border-[#D6D6D0] dark:border-[#27272A] shadow-sm truncate max-w-full ${isPos ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                            {formatCompactMoney(row.netPnL)}
                          </span>
                        )}
                        <div
                          className={`w-full rounded-t-xl flex items-start justify-center pt-1.5 px-1 transition-all duration-300 ${
                            isBest
                              ? 'bg-gradient-to-b from-profit to-[#047857] shadow-sm'
                              : isPos
                              ? 'bg-hatched-profit'
                              : 'bg-hatched-loss'
                          }`}
                          style={{ height: `${pct}%` }}
                        >
                          {isBest && (
                            <span className="font-mono text-[9px] font-bold bg-[#18181B] text-white px-2 py-0.5 rounded-full shadow-sm truncate max-w-full">
                              {formatCompactMoney(row.netPnL)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={`text-xs ${isBest ? 'font-bold text-[#0A0A0A] dark:text-[#F4F4F5]' : 'font-medium text-[#5C5C58] dark:text-[#A1A1AA]'}`}>
                        {row.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </AnalyticsCard>

          {/* Mistake & Discipline */}
          <AnalyticsCard aria-label="Mistake and Discipline">
            <AnalyticsCardHeader
              icon={AlertOctagon}
              iconClassName="bg-[#FEF2F2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA]"
              title="Mistake & Discipline"
              subtitle="Plan adherence P&L & mistake cost"
              right={
                <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B] text-[#065F46] dark:text-[#A7F3D0] whitespace-nowrap">
                  {onPlanPct}% On-Plan
                </span>
              }
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums">
                <span>Followed Plan ({analytics.followedMetrics.totalTrades}t)</span>
                <span>Mistakes ({analytics.brokePlanMetrics.totalTrades}t)</span>
              </div>
              <div className="h-2.5 rounded-full bg-[#F2F2EE] dark:bg-[#222226] overflow-hidden flex gap-1">
                <div className="h-full rounded-full bg-profit transition-all duration-500" style={{ width: `${onPlanPct}%` }} />
                <div className="h-full rounded-full bg-loss/80 transition-all duration-500" style={{ width: `${100 - onPlanPct}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <div className="rounded-xl border border-profit/25 bg-[#ECFDF5]/40 dark:bg-[#064E3B]/20 p-2.5 sm:p-3.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] dark:text-profit shrink-0" aria-hidden="true" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-[#047857] dark:text-profit uppercase truncate">Followed</span>
                </div>
                <div className={`text-base sm:text-lg font-mono font-semibold tabular-nums mt-1 truncate ${analytics.followedMetrics.netPnL >= 0 ? 'text-[#047857] dark:text-profit' : 'text-[#B91C1C] dark:text-loss'}`}>
                  {analytics.followedMetrics.totalTrades > 0 ? <AnimatedNumber value={analytics.followedMetrics.netPnL} formatter={formatCurrency} duration={550} /> : '$0.00'}
                </div>
                <span className="text-[10px] sm:text-[11px] font-mono text-[#5C5C58] dark:text-[#A1A1AA] block truncate">
                  {analytics.followedMetrics.totalTrades}t · {analytics.followedMetrics.winRate.toFixed(0)}% WR
                </span>
              </div>
              <div className="rounded-xl border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416] p-2.5 sm:p-3.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5 text-[#5C5C58] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] uppercase truncate">Broke Plan</span>
                </div>
                <div className={`text-base sm:text-lg font-mono font-semibold tabular-nums mt-1 truncate ${analytics.brokePlanMetrics.netPnL >= 0 ? 'text-[#0A0A0A] dark:text-[#F4F4F5]' : 'text-[#B91C1C] dark:text-loss'}`}>
                  {analytics.brokePlanMetrics.totalTrades > 0 ? <AnimatedNumber value={analytics.brokePlanMetrics.netPnL} formatter={formatCurrency} duration={550} /> : '$0.00'}
                </div>
                <span className="text-[10px] sm:text-[11px] font-mono text-[#5C5C58] dark:text-[#A1A1AA] block truncate">
                  {analytics.brokePlanMetrics.totalTrades}t · {analytics.brokePlanMetrics.winRate.toFixed(0)}% WR
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {displayMistakeTags.map((row) => (
                <div
                  key={row.tag}
                  className="rounded-xl border border-[#D6D6D0] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#141416] px-3 py-2 flex items-center justify-between gap-2 min-w-0"
                >
                  <span className="text-xs font-medium text-[#0A0A0A] dark:text-[#F4F4F5] truncate">{row.tag}</span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                      row.totalTrades === 0
                        ? 'text-[#047857] dark:text-profit'
                        : 'text-[#B91C1C] dark:text-loss'
                    }`}
                  >
                    {row.totalTrades}t
                  </span>
                </div>
              ))}
            </div>
          </AnalyticsCard>
        </div>
      </div>
    </div>
  );
}
