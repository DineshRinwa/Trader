import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, ChevronDown } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { bybitService } from '@/services/bybitService';

export function PositionSizeCalculator({
  entryPrice = '',
  stopLoss = '',
  takeProfit = '',
  leverage = 1,
}) {
  const [expanded, setExpanded] = useState(false);
  const [equity, setEquity] = useState('1000');
  const [riskMode, setRiskMode] = useState('PERCENT'); // 'PERCENT' | 'USD'
  const [riskInput, setRiskInput] = useState('1');
  const [entry, setEntry] = useState(entryPrice ? String(entryPrice) : '');
  const [stop, setStop] = useState(stopLoss ? String(stopLoss) : '');
  const [target, setTarget] = useState(takeProfit ? String(takeProfit) : '');
  const [lev, setLev] = useState(String(leverage || 1));

  useEffect(() => {
    bybitService
      .getStatus()
      .then((res) => {
        const eq = res?.balance?.totalEquityUsdt ?? res?.balance?.totalEquity;
        if (eq && Number(eq) > 0) {
          setEquity(String(Number(eq).toFixed(2)));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (entryPrice) setEntry(String(entryPrice));
  }, [entryPrice]);

  useEffect(() => {
    if (stopLoss) setStop(String(stopLoss));
  }, [stopLoss]);

  useEffect(() => {
    if (takeProfit) setTarget(String(takeProfit));
  }, [takeProfit]);

  useEffect(() => {
    if (leverage) setLev(String(leverage));
  }, [leverage]);

  const calc = useMemo(() => {
    const eqNum = Number(equity) || 0;
    const riskVal = Number(riskInput) || 0;
    const entryNum = Number(entry) || 0;
    const stopNum = Number(stop) || 0;
    const targetNum = Number(target) || 0;
    const levNum = Math.max(1, Number(lev) || 1);

    const riskUsd = riskMode === 'PERCENT' ? (eqNum * riskVal) / 100 : riskVal;
    const stopDist = Math.abs(entryNum - stopNum);
    const qty = entryNum > 0 && stopDist > 0 && riskUsd > 0 ? riskUsd / stopDist : 0;
    const posValue = qty * entryNum;
    const margin = posValue / levNum;
    const rewardDist = targetNum > 0 ? Math.abs(targetNum - entryNum) : 0;
    const rr = stopDist > 0 && rewardDist > 0 ? rewardDist / stopDist : 0;

    return {
      riskUsd,
      qty,
      posValue,
      margin,
      rr,
      stopPct: entryNum > 0 && stopDist > 0 ? (stopDist / entryNum) * 100 : 0,
    };
  }, [equity, riskMode, riskInput, entry, stop, target, lev]);

  return (
    <Card className="p-4 sm:p-5 shadow-card space-y-3 font-sans">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
            <Calculator className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground tracking-tight">
              Pre-Trade Position Size Calculator
            </h3>
            <p className="text-[11px] text-muted-foreground">
              {calc.qty > 0
                ? `Recommended Qty: ${calc.qty.toFixed(4)} · Risk: $${calc.riskUsd.toFixed(2)}`
                : 'Calculate exact order quantity from risk % or $ amount'}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-muted-foreground transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="pt-3 border-t border-border space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-muted-foreground">
                Equity (USDT)
              </label>
              <input
                type="number"
                step="any"
                value={equity}
                onChange={(e) => setEquity(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-input bg-surface-low font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Risk ({riskMode === 'PERCENT' ? '%' : '$'})
                </label>
                <button
                  type="button"
                  onClick={() => setRiskMode((m) => (m === 'PERCENT' ? 'USD' : 'PERCENT'))}
                  className="text-[10px] font-mono font-semibold text-primary hover:underline cursor-pointer"
                >
                  Switch to {riskMode === 'PERCENT' ? '$' : '%'}
                </button>
              </div>
              <input
                type="number"
                step="any"
                value={riskInput}
                onChange={(e) => setRiskInput(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-input bg-surface-low font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-muted-foreground">
                Entry Price
              </label>
              <input
                type="number"
                step="any"
                value={entry}
                onChange={(e) => setEntry(e.target.value)}
                placeholder="0.00"
                className="w-full h-9 px-2.5 rounded-md border border-input bg-surface-low font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-muted-foreground">
                Stop Loss
              </label>
              <input
                type="number"
                step="any"
                value={stop}
                onChange={(e) => setStop(e.target.value)}
                placeholder="0.00"
                className="w-full h-9 px-2.5 rounded-md border border-input bg-surface-low font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-muted-foreground">
                Leverage (x)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={lev}
                onChange={(e) => setLev(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-input bg-surface-low font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-md border border-border bg-surface-low p-2.5">
              <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Risk Amount</span>
              <span className="font-mono text-sm font-semibold text-loss-text tabular-nums">
                ${calc.riskUsd.toFixed(2)}
              </span>
            </div>
            <div className="rounded-md border border-primary/35 bg-primary/10 p-2.5">
              <span className="block text-[10px] font-semibold text-primary uppercase">Order Qty</span>
              <span className="font-mono text-sm font-bold text-foreground tabular-nums">
                {calc.qty > 0 ? calc.qty.toFixed(4) : '—'}
              </span>
            </div>
            <div className="rounded-md border border-border bg-surface-low p-2.5">
              <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Position Value</span>
              <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {calc.posValue > 0 ? `$${calc.posValue.toFixed(2)}` : '—'}
              </span>
            </div>
            <div className="rounded-md border border-border bg-surface-low p-2.5">
              <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Est. Margin</span>
              <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {calc.margin > 0 ? `$${calc.margin.toFixed(2)}` : '—'}
              </span>
            </div>
            <div className="rounded-md border border-border bg-surface-low p-2.5">
              <span className="block text-[10px] font-semibold text-muted-foreground uppercase">SL Dist / R:R</span>
              <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {calc.stopPct > 0 ? `${calc.stopPct.toFixed(2)}%` : '—'}
                {calc.rr > 0 ? ` · 1:${calc.rr.toFixed(2)}` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
