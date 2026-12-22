import React, { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/utils/formatters';
import {
  Calendar,
  ArrowLeft,
  ArrowLeftRight,
} from 'lucide-react';
import { TradeTable } from '@/features/trades/TradeTable';

export function DayDetailView({
  dateString,
  trades = [],
  patterns = [],
  onBack,
  onOpenTradeJournal,
}) {
  const tableScrollRef = useRef(null);

  const scrollTable = () => {
    const el = tableScrollRef.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 16;
    el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + 240, behavior: 'smooth' });
  };

  // Filter trades for this specific date
  const dayTrades = trades.filter((t) => t.dateClosed === dateString);
  const dayNetPnL = dayTrades.reduce((sum, t) => sum + (Number(t.netPnL) || 0), 0);
  const dayWins = dayTrades.filter((t) => Number(t.netPnL) > 0).length;
  const dayWinRate = dayTrades.length > 0 ? (dayWins / dayTrades.length) * 100 : 0;
  const dayFees = dayTrades.reduce((sum, t) => sum + Math.abs(Number(t.fees || 0)), 0);

  const dayStatusLabel =
    dayTrades.length === 0 ? 'No Trades' : dayNetPnL > 0 ? 'Profitable Day' : dayNetPnL < 0 ? 'Loss Day' : 'Breakeven Day';
  const dayStatusTone =
    dayTrades.length === 0
      ? 'bg-muted text-muted-foreground'
      : dayNetPnL > 0
      ? 'bg-profit-surface text-on-profit-surface'
      : dayNetPnL < 0
      ? 'bg-loss-surface text-on-loss-surface'
      : 'bg-muted text-foreground';
  const dayDotTone =
    dayTrades.length === 0 ? 'bg-muted-foreground' : dayNetPnL > 0 ? 'bg-profit' : dayNetPnL < 0 ? 'bg-loss' : 'bg-foreground';

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* 1. TOP HEADER CARD */}
      <div className="rounded-2xl p-4 sm:p-6 space-y-5 border border-border bg-card text-card-foreground shadow-card transition-colors">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            icon={ArrowLeft}
            className="rounded-full"
          >
            Back to Calendar
          </Button>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${dayStatusTone}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${dayDotTone}`} aria-hidden="true" />
            <span>{dayStatusLabel}</span>
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-full bg-foreground text-background flex items-center justify-center shrink-0">
              <Calendar className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold text-foreground tracking-tight">
                {formatDate(dateString, 'EEEE, MMMM dd, yyyy')}
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Daily Summary · Jump directly to any trade&apos;s Journal or Report
              </p>
            </div>
          </div>

          {/* 3-Column Day Summary Tiles */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:flex lg:items-stretch lg:gap-3 shrink-0">
            <div className="px-3 py-2.5 sm:px-4 sm:py-3 lg:min-w-[130px] rounded-xl border border-border bg-surface-low min-w-0">
              <div className="text-[10px] sm:text-[11px] font-medium text-muted-foreground whitespace-nowrap">Day Net P&amp;L</div>
              <div
                className={`text-xs sm:text-base font-bold font-mono tabular-nums mt-0.5 whitespace-nowrap truncate ${
                  dayNetPnL >= 0 ? 'text-profit-text' : 'text-loss-text'
                }`}
              >
                {formatCurrency(dayNetPnL)}
              </div>
            </div>
            <div className="px-3 py-2.5 sm:px-4 sm:py-3 lg:min-w-[125px] rounded-xl border border-border bg-surface-low min-w-0">
              <div className="text-[10px] sm:text-[11px] font-medium text-muted-foreground whitespace-nowrap">Day Win Rate</div>
              <div className="text-xs sm:text-base font-bold font-mono tabular-nums text-foreground mt-0.5 whitespace-nowrap truncate">
                {dayTrades.length} ({dayWinRate.toFixed(0)}%)
              </div>
            </div>
            <div className="px-3 py-2.5 sm:px-4 sm:py-3 lg:min-w-[120px] rounded-xl border border-border bg-surface-low min-w-0">
              <div className="text-[10px] sm:text-[11px] font-medium text-muted-foreground whitespace-nowrap">Fees Paid</div>
              <div className="text-xs sm:text-base font-bold font-mono tabular-nums text-loss-text mt-0.5 whitespace-nowrap truncate">
                -${dayFees.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. TRADES EXECUTED ON THIS PARTICULAR DATE */}
      <div className="rounded-2xl p-4 sm:p-6 space-y-4 border border-border bg-card shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-border">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              Trades on {formatDate(dateString, 'MMM dd, yyyy')} ({dayTrades.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Click Journal or Report on any trade to review SL/TP execution in Trade Journal without re-typing notes
            </p>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-mono tabular-nums ${
                dayTrades.length === 0
                  ? 'bg-surface-low border-border text-muted-foreground'
                  : dayNetPnL >= 0
                  ? 'bg-profit-surface/70 border-profit/20'
                  : 'bg-loss-surface/70 border-loss/20'
              }`}
            >
              Net:&nbsp;
              <strong className={dayNetPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}>
                {formatCurrency(dayNetPnL)}
              </strong>
            </span>
            {dayTrades.length > 0 && (
              <button
                type="button"
                onClick={scrollTable}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                title="Scroll table horizontally"
              >
                <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                <span>Scroll table</span>
              </button>
            )}
          </div>
        </div>

        <TradeTable
          trades={dayTrades}
          patterns={patterns}
          onOpenTradeJournal={onOpenTradeJournal}
          scrollRef={tableScrollRef}
        />
      </div>
    </div>
  );
}
