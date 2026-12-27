import React, { useState, useEffect, useCallback, useRef } from 'react';
import { bybitService } from '@/services/bybitService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton, TableRowsSkeleton } from '@/components/ui/Skeleton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { useGlobalData } from '@/context/GlobalDataContext';
import { formatCurrency } from '@/utils/formatters';
import { Activity, ArrowLeftRight, BookOpen, Clock, Image as ImageIcon, RefreshCw } from 'lucide-react';
import { BybitPnlModal } from '@/features/journal/BybitPnlCard';

function formatPrice(val) {
  if (val === '' || val === null || val === undefined) return '—';
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '—';
  return `$${n.toFixed(Math.abs(n) >= 1 ? 2 : 4)}`;
}

function formatLiveDuration(createdMs, nowMs = Date.now()) {
  if (!createdMs || nowMs <= createdMs) return '—';
  const totalSec = Math.floor((nowMs - createdMs) / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

const TPSL_STOP_TYPES = new Set([
  'StopLoss',
  'TakeProfit',
  'PartialStopLoss',
  'PartialTakeProfit',
  'TrailingStop',
]);

export function LiveOrdersCard({ onOpenJournal }) {
  const { serverStatus } = useGlobalData();
  const isServerOffline = serverStatus === 'disconnected';
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [connected, setConnected] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isStale, setIsStale] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedPnlPosId, setSelectedPnlPosId] = useState(null);
  const inFlightRef = useRef(false);
  const lastSnapshotRef = useRef('');
  const failCountRef = useRef(0);
  const positionsScrollRef = useRef(null);
  const ordersScrollRef = useRef(null);

  const scrollTable = (ref) => {
    const el = ref?.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 16;
    el.scrollTo({
      left: atEnd ? 0 : el.scrollLeft + 260,
      behavior: 'smooth',
    });
  };

  const fetchLive = useCallback(async () => {
    if (isServerOffline) {
      setSyncError(null);
      setIsLoading(false);
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await bybitService.getLiveOrdersAndPositions('linear');
      if (res.stale) {
        setIsStale(true);
        setSyncError(res.warning || 'Bybit API temporarily unreachable — retrying...');
        failCountRef.current += 1;
        return;
      }
      failCountRef.current = 0;
      setIsStale(false);
      const nextConnected = Boolean(res.connected);
      const nextPositions = res.positions || [];
      const nextOrders = (res.openOrders || []).filter(
        (o) => !o.reduceOnly && !o.closeOnTrigger && !TPSL_STOP_TYPES.has(o.stopOrderType)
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
      failCountRef.current += 1;
      setIsStale(true);
      setSyncError('Unable to sync live positions from Bybit.');
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }, [isServerOffline]);

  // Poll every 3s (backing off to 10s on repeated errors) to avoid Bybit rate limits
  useEffect(() => {
    let timer;
    let cancelled = false;

    const schedule = () => {
      const delay = failCountRef.current >= 2 ? 10000 : 3000;
      timer = setTimeout(async () => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          await fetchLive();
        }
        if (!cancelled) schedule();
      }, delay);
    };

    fetchLive().then(() => {
      if (!cancelled) schedule();
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchLive();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchLive]);

  // Keep Time Open ticking smoothly even when position snapshot is unchanged
  useEffect(() => {
    if (positions.length === 0) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [positions.length]);

  const totalActive = positions.length + openOrders.length;
  const totalUnrealizedPnL = positions.reduce((sum, p) => sum + (Number(p.unrealisedPnl) || 0), 0);

  if (isLoading) {
    return (
      <section
        aria-label="Loading live positions and limit orders"
        className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card font-sans"
      >
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="space-y-2 min-w-0">
              <Skeleton className="h-5 w-44 sm:w-52 max-w-full" />
              <Skeleton className="h-3.5 w-48 sm:w-64 max-w-full" />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </header>
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-3 sm:gap-4 px-4 py-3 bg-surface-low border-b border-border">
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="h-3.5 w-10" />
              <Skeleton className="h-3.5 w-12" />
              <Skeleton className="h-3.5 w-14 ml-auto" />
              <Skeleton className="hidden sm:block h-3.5 w-16" />
              <Skeleton className="hidden sm:block h-3.5 w-16 ml-auto" />
            </div>
            <TableRowsSkeleton rows={3} rowHeight="h-11" className="p-3" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl p-4 sm:p-6 space-y-5 bg-card border border-border shadow-card font-sans">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <span className="w-9 h-9 rounded-full bg-profit-surface text-on-profit-surface flex items-center justify-center shrink-0">
            <Activity className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate">
              Live Positions &amp; Limit Orders
            </h2>
            <p className="text-xs sm:text-[13px] text-muted-foreground truncate">
              Real-time open positions and pending limit orders from Bybit
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {positions.length > 0 && (
            <span
              className={`font-mono text-[11px] font-semibold px-3 py-1 rounded-full tabular-nums whitespace-nowrap ${
                totalUnrealizedPnL > 0
                  ? 'bg-profit-surface text-on-profit-surface'
                  : totalUnrealizedPnL < 0
                  ? 'bg-loss-surface text-on-loss-surface'
                  : 'bg-muted text-foreground'
              }`}
            >
              uPnL: {formatCurrency(totalUnrealizedPnL)}
            </span>
          )}
          <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-profit-surface text-on-profit-surface tabular-nums whitespace-nowrap">
            {positions.length} Live
          </span>
          <span className="font-mono text-[11px] font-medium px-3 py-1 rounded-full bg-muted text-foreground tabular-nums whitespace-nowrap">
            {openOrders.length} Limit
          </span>
        </div>
      </header>

      {syncError && !isServerOffline && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <AlertBanner type="warning" message={syncError} className="p-3" />
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={fetchLive}>
            Retry
          </Button>
        </div>
      )}

      {!connected ? (
        <div className="py-8 text-center text-sm text-muted-foreground rounded-md bg-surface-low border border-dashed border-border">
          Bybit is not connected. Connect your exchange API to view live positions and open limit orders.
        </div>
      ) : totalActive === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground rounded-md bg-surface-low border border-dashed border-border">
          {isServerOffline
            ? 'Backend is offline — live positions paused.'
            : syncError
            ? 'Live positions unavailable until Bybit responds.'
            : 'No live positions or open limit orders active on Bybit right now.'}
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity ${isStale ? 'opacity-65' : 'opacity-100'}`}>
          {positions.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${isStale ? 'bg-warning' : 'bg-profit'}`} aria-hidden="true" />
                  <span className="whitespace-nowrap">Live Positions ({positions.length}){isStale ? ' · Stale' : ''}</span>
                </div>
                <button
                  type="button"
                  onClick={() => scrollTable(positionsScrollRef)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer shrink-0"
                  title="Scroll table horizontally"
                >
                  <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                  <span>Scroll table</span>
                </button>
              </div>
              <div ref={positionsScrollRef} className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[1520px] table-fixed text-left border-collapse whitespace-nowrap">
                  <colgroup>
                    <col className="w-[105px]" />
                    <col className="w-[75px]" />
                    <col className="w-[80px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[100px]" />
                    <col className="w-[75px]" />
                    <col className="w-[90px]" />
                    <col className="w-[95px]" />
                    <col className="w-[85px]" />
                    <col className="w-[85px]" />
                    <col className="w-[100px]" />
                    <col className="w-[115px]" />
                    <col className="w-[125px]" />
                    <col className={onOpenJournal ? 'w-[165px]' : 'w-[70px]'} />
                  </colgroup>
                  <thead className="bg-surface-low text-muted-foreground font-medium border-b border-border text-xs">
                    <tr>
                      <th scope="col" className="py-3 px-4">Symbol</th>
                      <th scope="col" className="py-3 px-4">Side</th>
                      <th scope="col" className="py-3 px-4">Qty</th>
                      <th scope="col" className="py-3 px-4">Value</th>
                      <th scope="col" className="py-3 px-4">Entry Price</th>
                      <th scope="col" className="py-3 px-4">Mark Price</th>
                      <th scope="col" className="py-3 px-4 text-right">Margin</th>
                      <th scope="col" className="py-3 px-4">Leverage</th>
                      <th scope="col" className="py-3 px-4">Mode</th>
                      <th scope="col" className="py-3 px-4">Liq Price</th>
                      <th scope="col" className="py-3 px-4">SL</th>
                      <th scope="col" className="py-3 px-4">TP</th>
                      <th scope="col" className="py-3 px-4">Time Open</th>
                      <th scope="col" className="py-3 px-4 text-right">Unrealized P&amp;L</th>
                      <th scope="col" className="py-3 px-4 text-right">Realized / Funding</th>
                      <th scope="col" className="py-3 px-4 text-right">{onOpenJournal ? 'Journal' : 'Share'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {positions.map((pos) => {
                      const isProfit = pos.unrealisedPnl > 0;
                      const isLoss = pos.unrealisedPnl < 0;
                      const realized = Number(pos.curRealisedPnl || 0);
                      const isLiqRisk =
                        pos.liqPrice > 0 &&
                        pos.markPrice > 0 &&
                        Math.abs(pos.markPrice - pos.liqPrice) / pos.markPrice <= 0.03;
                      const isHighLev = Number(pos.leverage) >= 20;
                      const marginPillClass = isLiqRisk
                        ? 'bg-loss-surface text-on-loss-surface'
                        : isHighLev
                        ? 'bg-warning/15 text-warning'
                        : 'bg-muted text-foreground';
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
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-muted-foreground" title={pos.entryPrice ? `$${pos.entryPrice}` : undefined}>
                            {formatPrice(pos.entryPrice)}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground" title={pos.markPrice ? `$${pos.markPrice}` : undefined}>
                            {formatPrice(pos.markPrice)}
                          </td>
                          <td className="py-3.5 px-4 text-right text-[13px] font-mono tabular-nums">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-md font-semibold leading-none ${marginPillClass}`}
                              title={isLiqRisk ? 'Liquidation risk: within 3% of mark price' : isHighLev ? 'High leverage (20x+)' : undefined}
                            >
                              ${Number(pos.positionIM || 0).toFixed(2)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            {pos.leverage}x
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center justify-center leading-none text-[11px] font-medium px-2.5 py-1.5 rounded-full bg-muted text-foreground">
                              {pos.tradeMode || 'Cross'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-loss-text" title={pos.liqPrice ? `$${pos.liqPrice}` : undefined}>
                            {formatPrice(pos.liqPrice)}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-loss-text" title={pos.stopLoss ? `$${pos.stopLoss}` : undefined}>
                            {formatPrice(pos.stopLoss)}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-profit-text" title={pos.takeProfit ? `$${pos.takeProfit}` : undefined}>
                            {formatPrice(pos.takeProfit)}
                          </td>
                          <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                            {formatLiveDuration(pos.createdTime, nowMs)}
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
                          <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedPnlPosId(pos.id)}
                                className="inline-flex items-center justify-center p-1.5 rounded-full border border-border bg-surface-low dark:bg-muted text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                                title="View Bybit Share P&L Card"
                                aria-label={`View Bybit Share P&L card for ${pos.symbol}`}
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                              </button>
                              {onOpenJournal && (
                                <button
                                  type="button"
                                  onClick={() => onOpenJournal(pos)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>Journal</span>
                                </button>
                              )}
                            </div>
                          </td>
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
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-3.5 h-3.5 text-warning shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">Open Limit Orders ({openOrders.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => scrollTable(ordersScrollRef)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border bg-surface-low hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer shrink-0"
                  title="Scroll table horizontally"
                >
                  <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                  <span>Scroll table</span>
                </button>
              </div>
              <div ref={ordersScrollRef} className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[930px] table-fixed text-left border-collapse whitespace-nowrap">
                  <colgroup>
                    <col className="w-[115px]" />
                    <col className="w-[80px]" />
                    <col className="w-[85px]" />
                    <col className="w-[110px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[95px]" />
                    <col className="w-[110px]" />
                    {onOpenJournal && <col className="w-[125px]" />}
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
                          {formatPrice(ord.price > 0 ? ord.price : ord.triggerPrice)}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-foreground">
                          {ord.qty > 0 && ord.leavesQty != null && ord.leavesQty !== ord.qty
                            ? `${ord.leavesQty} / ${ord.qty}`
                            : (ord.leavesQty ?? ord.qty ?? '—')}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-loss-text">
                          {formatPrice(ord.stopLoss)}
                        </td>
                        <td className="py-3.5 px-4 text-[13px] font-mono tabular-nums text-profit-text">
                          {formatPrice(ord.takeProfit)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                            {ord.orderStatus}
                          </span>
                        </td>
                        {onOpenJournal && (
                          <td className="py-3.5 pl-4 pr-5 text-right">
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
      <BybitPnlModal
        trade={
          selectedPnlPosId
            ? (() => {
                const pos = positions.find((p) => p.id === selectedPnlPosId);
                return pos ? { ...pos, isLive: true } : null;
              })()
            : null
        }
        isOpen={Boolean(selectedPnlPosId)}
        onClose={() => setSelectedPnlPosId(null)}
      />
    </section>
  );
}
