import React, { useState, useEffect, useCallback, useRef } from 'react';
import { bybitService } from '@/services/bybitService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { formatCurrency } from '@/utils/formatters';
import { Activity, BookOpen, Clock, RefreshCw } from 'lucide-react';

function formatLiveDuration(createdMs) {
  if (!createdMs || Date.now() <= createdMs) return '—';
  const totalSec = Math.floor((Date.now() - createdMs) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function LiveOrdersCard({ onOpenJournal }) {
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [connected, setConnected] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const inFlightRef = useRef(false);
  const lastSnapshotRef = useRef('');

  const fetchLive = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await bybitService.getLiveOrdersAndPositions('linear');
      if (res.stale) {
        setSyncError(res.warning || 'Bybit API temporarily unreachable — retrying...');
        return;
      }
      const nextConnected = Boolean(res.connected);
      const nextPositions = res.positions || [];
      const nextOrders = (res.openOrders || []).filter(
        (o) => !o.reduceOnly && !o.closeOnTrigger && !o.stopOrderType
      );
      const snapshot = JSON.stringify({ c: nextConnected, p: nextPositions, o: nextOrders });
      if (snapshot !== lastSnapshotRef.current) {
        lastSnapshotRef.current = snapshot;
        setConnected(nextConnected);
        setPositions(nextPositions);
        setOpenOrders(nextOrders);
      }
      setSyncError(null);
    } catch (err) {
      setSyncError(err.message || 'Unable to sync live positions from Bybit.');
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLive();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchLive();
      }
    }, 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchLive();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchLive]);

  const totalActive = positions.length + openOrders.length;

  return (
    <section className="rounded-xl p-6 space-y-5 bg-card border border-border shadow-card font-sans">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-profit-surface text-on-profit-surface flex items-center justify-center shrink-0">
            <Activity className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-foreground tracking-tight">
              Live Positions &amp; Limit Orders
            </h2>
            <p className="text-[13px] text-muted-foreground">
              Real-time open positions and pending limit orders from Bybit
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-profit-surface text-on-profit-surface tabular-nums">
            {positions.length} Live
          </span>
          <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-muted text-foreground tabular-nums">
            {openOrders.length} Limit
          </span>
        </div>
      </header>

      {syncError && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <AlertBanner type="warning" message={syncError} className="p-3" />
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={fetchLive}>
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2.5 py-2" aria-label="Loading live orders">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-11 w-full rounded-md" />
          ))}
        </div>
      ) : !connected ? (
        <div className="py-8 text-center text-sm text-muted-foreground rounded-md bg-surface-low border border-dashed border-border">
          Bybit is not connected. Connect your exchange API to view live positions and open limit orders.
        </div>
      ) : totalActive === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground rounded-md bg-surface-low border border-dashed border-border">
          No live positions or open limit orders active on Bybit right now.
        </div>
      ) : (
        <div className="space-y-6">
          {positions.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span className="w-2 h-2 rounded-full bg-profit" aria-hidden="true" />
                <span>Live Positions ({positions.length})</span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[1320px] table-fixed text-left border-collapse whitespace-nowrap">
                  <colgroup>
                    <col className="w-[105px]" />
                    <col className="w-[75px]" />
                    <col className="w-[80px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[90px]" />
                    <col className="w-[75px]" />
                    <col className="w-[85px]" />
                    <col className="w-[95px]" />
                    <col className="w-[85px]" />
                    <col className="w-[85px]" />
                    <col className="w-[85px]" />
                    <col className="w-[115px]" />
                    <col className="w-[110px]" />
                    {onOpenJournal && <col className="w-[95px]" />}
                  </colgroup>
                  <thead className="bg-surface-low text-muted-foreground font-medium border-b border-border text-xs">
                    <tr>
                      <th scope="col" className="py-3 px-4">Symbol</th>
                      <th scope="col" className="py-3 px-4">Side</th>
                      <th scope="col" className="py-3 px-4">Qty</th>
                      <th scope="col" className="py-3 px-4">Value</th>
                      <th scope="col" className="py-3 px-4">Entry Price</th>
                      <th scope="col" className="py-3 px-4">Mark Price</th>
                      <th scope="col" className="py-3 px-4">Margin</th>
                      <th scope="col" className="py-3 px-4">Leverage</th>
                      <th scope="col" className="py-3 px-4">Mode</th>
                      <th scope="col" className="py-3 px-4">Liq Price</th>
                      <th scope="col" className="py-3 px-4">SL</th>
                      <th scope="col" className="py-3 px-4">TP</th>
                      <th scope="col" className="py-3 px-4">Time Open</th>
                      <th scope="col" className="py-3 px-4 text-right">Unrealized P&amp;L</th>
                      <th scope="col" className="py-3 px-4 text-right">Realized P&amp;L</th>
                      {onOpenJournal && <th scope="col" className="py-3 px-4 text-right">Journal</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {positions.map((pos) => {
                      const isProfit = pos.unrealisedPnl > 0;
                      const isLoss = pos.unrealisedPnl < 0;
                      const realized = Number(pos.curRealisedPnl || 0);
                      return (
                        <tr key={pos.id} className="hover:bg-surface-low transition-colors">
                          <td className="py-3.5 px-4 text-[14px] font-semibold text-foreground">{pos.symbol}</td>
                          <td className="py-3.5 px-4">
                            <Badge variant={pos.side === 'LONG' ? 'profit' : 'loss'}>
                              {pos.side === 'LONG' ? 'Long' : 'Short'}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            {pos.size}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            ${Number(pos.positionValue || 0).toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-muted-foreground">
                            ${pos.entryPrice}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            ${pos.markPrice}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            ${Number(pos.positionIM || 0).toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            {pos.leverage}x
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-muted text-foreground">
                              {pos.tradeMode || 'Cross'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-loss-text">
                            {pos.liqPrice ? `$${pos.liqPrice}` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-loss-text">
                            {pos.stopLoss ? `$${pos.stopLoss}` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-profit-text">
                            {pos.takeProfit ? `$${pos.takeProfit}` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            {formatLiveDuration(pos.createdTime)}
                          </td>
                          <td
                            className={`py-3.5 px-4 text-right text-[13px] font-mono tabular-nums font-semibold ${
                              isProfit ? 'text-profit-text' : isLoss ? 'text-loss-text' : 'text-foreground'
                            }`}
                          >
                            {formatCurrency(pos.unrealisedPnl)}
                          </td>
                          <td
                            className={`py-3.5 px-4 text-right text-[13px] font-mono tabular-nums font-medium ${
                              realized > 0 ? 'text-profit-text' : realized < 0 ? 'text-loss-text' : 'text-muted-foreground'
                            }`}
                          >
                            {formatCurrency(realized)}
                          </td>
                          {onOpenJournal && (
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => onOpenJournal(pos)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>Journal</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {openOrders.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Clock className="w-3.5 h-3.5 text-warning" aria-hidden="true" />
                <span>Open Limit Orders ({openOrders.length})</span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[880px] table-fixed text-left border-collapse whitespace-nowrap">
                  <colgroup>
                    <col className="w-[115px]" />
                    <col className="w-[80px]" />
                    <col className="w-[85px]" />
                    <col className="w-[110px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[110px]" />
                    {onOpenJournal && <col className="w-[95px]" />}
                  </colgroup>
                  <thead className="bg-surface-low text-muted-foreground font-medium border-b border-border text-xs">
                    <tr>
                      <th scope="col" className="py-3 px-4">Symbol</th>
                      <th scope="col" className="py-3 px-4">Side</th>
                      <th scope="col" className="py-3 px-4">Type</th>
                      <th scope="col" className="py-3 px-4">Order Price</th>
                      <th scope="col" className="py-3 px-4">Qty</th>
                      <th scope="col" className="py-3 px-4">SL</th>
                      <th scope="col" className="py-3 px-4">TP</th>
                      <th scope="col" className="py-3 px-4 text-right">Status</th>
                      {onOpenJournal && <th scope="col" className="py-3 px-4 text-right">Journal</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {openOrders.map((ord) => (
                      <tr key={ord.orderId} className="hover:bg-surface-low transition-colors">
                        <td className="py-3.5 px-4 text-[14px] font-semibold text-foreground">{ord.symbol}</td>
                        <td className="py-3.5 px-4">
                          <Badge variant={ord.side === 'LONG' ? 'profit' : 'loss'}>
                            {ord.side === 'LONG' ? 'Long' : 'Short'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-[13px] text-muted-foreground">{ord.orderType}</td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                          ${ord.price > 0 ? ord.price : ord.triggerPrice || 0}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                          {ord.leavesQty}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-loss-text">
                          {ord.stopLoss ? `$${ord.stopLoss}` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-profit-text">
                          {ord.takeProfit ? `$${ord.takeProfit}` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                            {ord.orderStatus}
                          </span>
                        </td>
                        {onOpenJournal && (
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenJournal(ord)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Journal</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
