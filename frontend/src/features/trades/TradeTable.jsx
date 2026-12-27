import React, { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { BookOpen, ChevronLeft, ChevronRight, FileText, Image as ImageIcon } from 'lucide-react';
import { BybitPnlModal } from '@/features/journal/BybitPnlCard';
import { formatCurrency, formatRMultiple, formatDate } from '@/utils/formatters';

const PAGE_SIZE = 20;

export function TradeTable({ trades = [], patterns = [], onOpenTradeJournal = null, scrollRef = null }) {
  const [page, setPage] = useState(1);
  const [selectedPnlTrade, setSelectedPnlTrade] = useState(null);

  const patternMap = React.useMemo(() => {
    return new Map(patterns.map((p) => [p.id, p.name]));
  }, [patterns]);

  const totalPages = Math.max(1, Math.ceil(trades.length / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);

  const paginatedTrades = React.useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return trades.slice(start, start + PAGE_SIZE);
  }, [trades, page]);

  if (trades.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground rounded-md bg-surface-low border border-dashed border-border font-sans">
        No trades recorded for this filter selection.
      </div>
    );
  }

  const startIndex = (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, trades.length);

  return (
    <div className="space-y-3 font-sans">
      <div ref={scrollRef} className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-[13px] text-foreground">
          <thead className="bg-surface-low text-muted-foreground font-medium border-b border-border text-xs">
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Symbol</th>
              <th className="py-3 px-4">Pattern</th>
              <th className="py-3 px-4">Side</th>
              <th className="py-3 px-4 text-right">Entry / Exit</th>
              <th className="py-3 px-4 text-right">Qty</th>
              <th className="py-3 px-4 text-right">R</th>
              <th className="py-3 px-4 text-right">Net P&amp;L</th>
              {onOpenTradeJournal && <th className="py-3 px-4 text-right">Trade Journal</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedTrades.map((t) => {
              const isProfit = t.netPnL > 0;
              const isLoss = t.netPnL < 0;

              return (
                <tr key={t.id} className="bg-card hover:bg-surface-low transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap text-muted-foreground font-mono tabular-nums">
                    {formatDate(t.dateClosed, 'MMM dd')}
                  </td>
                  <td className="py-3 px-4 font-semibold text-foreground">{t.symbol}</td>
                  <td className="py-3 px-4 text-muted-foreground">
                    {patternMap.get(t.patternId) || 'Unknown'}
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant={t.direction === 'LONG' ? 'profit' : 'loss'}>
                      {t.direction === 'LONG' ? 'Long' : 'Short'}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right text-muted-foreground font-mono tabular-nums">
                    ${t.entry} → ${t.exit}
                  </td>
                  <td className="py-3 px-4 text-right text-muted-foreground font-mono tabular-nums">{t.quantity}</td>
                  <td className="py-3 px-4 text-right text-foreground font-mono tabular-nums font-medium">
                    {formatRMultiple(t.rMultiple)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                      isProfit ? 'text-profit-text' : isLoss ? 'text-loss-text' : 'text-foreground'
                    }`}
                  >
                    {formatCurrency(t.netPnL)}
                  </td>
                  {onOpenTradeJournal && (
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPnlTrade(t)}
                          className="inline-flex items-center justify-center p-1.5 rounded-full border border-border bg-surface-low dark:bg-muted text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                          title="View Bybit Share P&L Card"
                          aria-label={`View Bybit Share P&L card for ${t.symbol}`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTradeJournal(t, 'COMPLETED')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                          title="Edit Post-Trade SL/TP in Trade Journal"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>Journal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTradeJournal(t, 'VIEW')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                          title="View Read-Only Trade Report"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Report</span>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">
            Showing {startIndex}–{endIndex} of {trades.length} trades
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={ChevronLeft}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span className="font-mono tabular-nums text-foreground px-2">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <BybitPnlModal
        trade={selectedPnlTrade}
        isOpen={Boolean(selectedPnlTrade)}
        onClose={() => setSelectedPnlTrade(null)}
      />
    </div>
  );
}
