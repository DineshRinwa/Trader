import React from 'react';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/utils/formatters';
import {
  Calendar,
  ArrowLeft,
  BookOpen,
  StickyNote,
} from 'lucide-react';
import { TradeTable } from '@/features/trades/TradeTable';

export function DayDetailView({
  dateString,
  trades = [],
  patterns = [],
  onBack,
  onOpenTradeJournal,
  onOpenJournalTab,
  onOpenNotesMacro,
}) {
  // Filter trades for this specific date
  const dayTrades = trades.filter((t) => t.dateClosed === dateString);
  const dayNetPnL = dayTrades.reduce((sum, t) => sum + (Number(t.netPnL) || 0), 0);
  const dayWins = dayTrades.filter((t) => Number(t.netPnL) > 0).length;
  const dayWinRate = dayTrades.length > 0 ? (dayWins / dayTrades.length) * 100 : 0;
  const dayFees = dayTrades.reduce((sum, t) => sum + Math.abs(Number(t.fees || 0)), 0);

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* 1. TOP HEADER CARD */}
      <div className="rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-border bg-card text-card-foreground shadow-card transition-colors">
        <div className="flex items-center gap-3.5">
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-foreground" aria-hidden="true" />
              <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                {formatDate(dateString, 'EEEE, MMMM dd, yyyy')}
              </h1>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Daily Summary · Jump directly to any trade&apos;s Journal or Report
            </p>
          </div>
        </div>

        {/* Day Summary Badges & Quick Action */}
        <div className="flex items-center gap-2.5 flex-wrap self-end lg:self-auto">
          <div className="px-3.5 py-2 rounded-md border border-border bg-surface-low text-right">
            <div className="text-[11px] font-semibold text-muted-foreground">Day Net P&amp;L</div>
            <div
              className={`text-sm font-bold font-mono tabular-nums ${
                dayNetPnL >= 0 ? 'text-profit-text' : 'text-loss-text'
              }`}
            >
              {formatCurrency(dayNetPnL)}
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-md border border-border bg-surface-low text-right">
            <div className="text-[11px] font-semibold text-muted-foreground">Day Win Rate</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-foreground">
              {dayTrades.length} trades ({dayWinRate.toFixed(0)}%)
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-md border border-border bg-surface-low text-right">
            <div className="text-[11px] font-semibold text-muted-foreground">Fees Paid</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-loss-text">
              -${dayFees.toFixed(2)}
            </div>
          </div>

          {onOpenJournalTab && (
            <Button
              variant="primary"
              size="sm"
              onClick={onOpenJournalTab}
              icon={BookOpen}
            >
              Open Trade Journal
            </Button>
          )}
        </div>
      </div>

      {/* 2. TRADES EXECUTED ON THIS PARTICULAR DATE */}
      <div className="rounded-xl p-6 space-y-4 border border-border bg-card shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              Trades on {formatDate(dateString, 'MMM dd, yyyy')} ({dayTrades.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Click Journal or Report on any trade to review SL/TP execution in Trade Journal without re-typing notes
            </p>
          </div>
          <span className="text-xs text-muted-foreground font-mono">
            Net: <strong className={dayNetPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}>{formatCurrency(dayNetPnL)}</strong>
          </span>
        </div>
        <TradeTable
          trades={dayTrades}
          patterns={patterns}
          onOpenTradeJournal={onOpenTradeJournal}
        />
      </div>

      {/* 3. NOTES & MACRO LINK */}
      {onOpenNotesMacro && (
        <div className="rounded-xl p-5 border border-border bg-card shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Day Notes &amp; Macro Context
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              View, add, or edit notes and macro context for {formatDate(dateString, 'MMM dd, yyyy')} on the dedicated Notes &amp; Macro page.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={StickyNote}
            onClick={() => onOpenNotesMacro(dateString)}
          >
            Open Notes &amp; Macro
          </Button>
        </div>
      )}
    </div>
  );
}
