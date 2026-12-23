import React, { useState, useMemo, useEffect } from 'react';
import {
  format,
  startOfMonth,
  eachDayOfInterval,
  startOfWeek,
  isSameMonth,
  isSameDay,
  addDays,
  addMonths,
  subMonths,
  parseISO,
  isValid,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import { formatCurrency } from '@/utils/formatters';
import { dayContextService } from '@/services/dayContextService';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { CalendarGridSkeleton } from '@/components/ui/Skeleton';
import { useGlobalData } from '@/context/GlobalDataContext';

export function CalendarView({
  trades = [],
  onSelectDate,
  variant = 'compact',
  headerExtra = null,
  isLoading = false,
  embedded = false,
}) {
  const isFull = variant === 'full';
  const { serverStatus } = useGlobalData();
  const [currentMonth, setCurrentMonth] = useState(() => {
    if (variant === 'full') {
      const m = new URLSearchParams(window.location.search).get('month');
      if (m && /^\d{4}-\d{2}$/.test(m)) {
        const parsed = parseISO(`${m}-01`);
        if (isValid(parsed)) return parsed;
      }
    }
    return new Date();
  });
  const [contextSummary, setContextSummary] = useState({});
  const [contextError, setContextError] = useState('');
  const [summaryRetryKey, setSummaryRetryKey] = useState(0);

  // Aggregate trades by date string YYYY-MM-DD
  const dayDataMap = useMemo(() => {
    const map = new Map();
    trades.forEach((trade) => {
      const dateKey = trade.dateClosed;
      if (!map.has(dateKey)) {
        map.set(dateKey, { netPnL: 0, count: 0 });
      }
      const item = map.get(dateKey);
      item.netPnL += Number(trade.netPnL) || 0;
      item.count += 1;
    });
    return map;
  }, [trades]);

  const monthStart = startOfMonth(currentMonth);
  const startDate = startOfWeek(monthStart);
  // Fixed 6-week (42-day) grid prevents vertical height jumps between months
  const endDate = addDays(startDate, 41);

  const days = eachDayOfInterval({ start: startDate, end: endDate });
  const rangeStartKey = format(startDate, 'yyyy-MM-dd');
  const rangeEndKey = format(endDate, 'yyyy-MM-dd');

  useEffect(() => {
    if (!isFull) return;
    const params = new URLSearchParams(window.location.search);
    const monthKey = format(currentMonth, 'yyyy-MM');
    if (params.get('month') !== monthKey) {
      params.set('month', monthKey);
      window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    }
  }, [isFull, currentMonth]);

  useEffect(() => {
    if (serverStatus === 'disconnected') {
      setContextError('');
      return;
    }
    let cancelled = false;
    setContextError('');
    dayContextService
      .getCalendarSummary({ startDate: rangeStartKey, endDate: rangeEndKey })
      .then((data) => {
        if (!cancelled && data) setContextSummary(data);
      })
      .catch((err) => {
        console.error('Failed to load calendar context summary:', err);
        if (!cancelled) {
          setContextError("Couldn't load day notes & macro badges.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [rangeStartKey, rangeEndKey, summaryRetryKey, serverStatus]);

  // Calculate Month Total P&L and trade count
  const { monthTotal, monthTradeCount } = useMemo(() => {
    let total = 0;
    let count = 0;
    days.forEach((day) => {
      if (isSameMonth(day, monthStart)) {
        const key = format(day, 'yyyy-MM-dd');
        const data = dayDataMap.get(key);
        if (data) {
          total += data.netPnL;
          count += data.count;
        }
      }
    });
    return { monthTotal: total, monthTradeCount: count };
  }, [days, dayDataMap, monthStart]);

  const monthControls = (
    <div className="inline-flex items-center gap-0.5 sm:gap-1 p-1 rounded-full border border-border bg-card shrink-0 font-sans">
      <button
        type="button"
        onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
        title="Previous Month"
        aria-label="Previous month"
      >
        <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      </button>
      <button
        type="button"
        onClick={() => setCurrentMonth(new Date())}
        className="px-2.5 sm:px-3.5 py-1 text-[11px] sm:text-xs text-foreground font-medium hover:bg-muted rounded-full transition-colors cursor-pointer whitespace-nowrap"
      >
        Today
      </button>
      <button
        type="button"
        onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
        title="Next Month"
        aria-label="Next month"
      >
        <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      </button>
    </div>
  );

  const formatCompactPnL = (val) => {
    const n = Number(val) || 0;
    const abs = Math.abs(n);
    const sign = n > 0 ? '+' : n < 0 ? '-' : '';
    if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
    return `${sign}$${Math.round(abs)}`;
  };

  const calendarGrid = isLoading ? (
    <CalendarGridSkeleton variant={isFull ? 'full' : 'compact'} />
  ) : (
    <div
      className={
        embedded
          ? 'flex flex-col justify-between h-full text-card-foreground font-sans'
          : 'rounded-xl px-2.5 py-3.5 sm:p-6 flex flex-col justify-between h-full border border-border bg-card text-card-foreground font-sans shadow-card transition-colors'
      }
    >
      {!isFull && (
        <div className="space-y-1.5 mb-3 sm:mb-4 pb-3 sm:pb-4 border-b border-border">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
                <CalendarIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
              </span>
              <h3 className="text-base sm:text-lg font-semibold text-foreground tracking-tight truncate">
                Calendar View
              </h3>
            </div>
            {monthControls}
          </div>
          <p className="text-[11px] sm:text-xs text-muted-foreground font-sans">
            {format(currentMonth, 'MMMM yyyy')} · Month Net:{' '}
            <span className={`font-mono tabular-nums font-semibold ${monthTotal >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
              {formatCurrency(monthTotal)}
            </span>
          </p>
        </div>
      )}

      {contextError && (
        <AlertBanner
          type="warning"
          className="mb-4"
          message={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{contextError}</span>
              <button
                type="button"
                onClick={() => setSummaryRetryKey((k) => k + 1)}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          }
          onDismiss={() => setContextError('')}
        />
      )}

      {/* Weekday Names Header */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[10px] sm:text-[11px] font-semibold text-muted-foreground tracking-[0.03em] mb-1.5 sm:mb-2 font-sans">
        {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
          <div key={d} className={isFull ? 'py-1.5 sm:py-2' : 'py-1'}>
            {d}
          </div>
        ))}
      </div>

      {/* Day Tiles Grid */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2 font-sans">
        {days.map((day) => {
          const dateKey = format(day, 'yyyy-MM-dd');
          const isCurrentMonth = isSameMonth(day, monthStart);
          const dayData = dayDataMap.get(dateKey);
          const isToday = isSameDay(day, new Date());

          let bgClass = 'bg-surface-low/60 text-muted-foreground border-border/60';
          let pnlColor = 'text-muted-foreground';

          if (isCurrentMonth) {
            if (dayData && dayData.count > 0) {
              if (dayData.netPnL > 0) {
                bgClass = 'bg-profit-surface border-profit/45 hover:border-profit/75';
                pnlColor = 'text-on-profit-surface font-semibold';
              } else if (dayData.netPnL < 0) {
                bgClass = 'bg-loss-surface border-loss/45 hover:border-loss/75';
                pnlColor = 'text-on-loss-surface font-semibold';
              } else {
                bgClass = 'bg-surface-low border-border hover:border-foreground/30';
                pnlColor = 'text-foreground font-medium';
              }
            } else {
              bgClass = 'bg-surface-low border-border hover:border-foreground/25';
              pnlColor = 'text-muted-foreground';
            }
          }

          const ctx = contextSummary[dateKey];
          const hasReview = Boolean(ctx && (ctx.noteCount > 0 || ctx.hasMacro));
          const contextBadgeText = ctx?.macroEvent || ctx?.labels?.[0] || (ctx?.noteCount > 0 ? `${ctx.noteCount}n` : null);

          return (
            <button
              type="button"
              key={dateKey}
              onClick={() => onSelectDate && onSelectDate(dateKey)}
              className={`${isFull ? 'min-h-[64px] sm:min-h-[108px] p-1 sm:p-3' : 'min-h-[48px] sm:min-h-[68px] p-1 sm:p-2'} w-full min-w-0 rounded-md border transition-colors duration-150 cursor-pointer flex flex-col justify-between text-left font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${bgClass} ${
                isToday ? `${dayData && dayData.count > 0 ? '' : 'bg-card '}border-2 border-primary` : ''
              }`}
              aria-label={`${format(day, 'MMMM d, yyyy')}${dayData?.count ? `, ${dayData.count} trades, ${formatCurrency(dayData.netPnL)}` : ', no trades'}${hasReview ? ', has notes or macro' : ''}`}
              title="Click to view day analysis and pages"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <span
                    className={`font-mono text-[11px] ${
                      isToday
                        ? 'font-semibold text-foreground'
                        : isCurrentMonth
                        ? 'text-muted-foreground'
                        : 'text-muted-foreground/50'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>
                  {hasReview && (
                    <span
                      title={[
                        ctx?.noteCount ? `${ctx.noteCount} note(s)` : null,
                        ctx?.hasMacro ? `Macro: ${ctx.macroEvent || ctx.macroVolatility || 'Saved'}` : null,
                        ctx?.labels?.length ? `Labels: ${ctx.labels.join(', ')}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      className="w-1.5 h-1.5 rounded-full bg-primary"
                    />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {isFull && contextBadgeText && (
                    <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold bg-primary/12 text-primary border border-primary/25 truncate max-w-[64px]">
                      {contextBadgeText}
                    </span>
                  )}
                  {dayData && dayData.count > 0 && (
                    <span className={`${isFull ? 'inline text-[9px] sm:text-[11px]' : 'hidden sm:inline text-[10px] sm:text-[11px]'} font-mono tabular-nums ${isToday ? 'text-muted-foreground' : pnlColor}`}>
                      {dayData.count}t
                    </span>
                  )}
                </div>
              </div>

              {dayData && dayData.count > 0 ? (
                <div className={`${isFull ? 'text-[10px] sm:text-[13px]' : 'text-[9px] sm:text-[11px]'} font-mono tabular-nums truncate tracking-tight ${pnlColor}`}>
                  <span className="sm:hidden">{formatCompactPnL(dayData.netPnL)}</span>
                  <span className="hidden sm:inline">{formatCurrency(dayData.netPnL)}</span>
                </div>
              ) : (
                <div className={`${isFull ? 'text-[10px] sm:text-[13px]' : 'text-[9px] sm:text-[11px]'} text-muted-foreground/60 font-mono`}>—</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  if (!isFull) return calendarGrid;

  return (
    <div className="flex flex-col gap-6 font-sans">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] md:text-[40px] leading-[34px] md:leading-[46px] font-bold tracking-[-0.025em] text-foreground">
            Calendar View
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground tabular-nums">
            {format(currentMonth, 'MMMM yyyy')} · Month Net:{' '}
            <span className={`font-semibold ${monthTotal >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
              {formatCurrency(monthTotal)}
            </span>{' '}
            · {monthTradeCount} trades logged
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto">
          {headerExtra}
          <div className="justify-self-end sm:justify-self-auto">
            {monthControls}
          </div>
        </div>
      </section>

      {calendarGrid}
    </div>
  );
}
