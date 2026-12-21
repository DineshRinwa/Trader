import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, ChevronDown, Copy, Check, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { bybitService } from '@/services/bybitService';

const RISK_PCT_PRESETS = ['0.5', '1', '2', '3'];
const LEVERAGE_PRESETS = ['5', '10', '20'];

function toPositiveInput(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? String(val) : '';
}

function formatQty(q) {
  if (!Number.isFinite(q) || q <= 0) return '—';
  return q >= 100 ? q.toFixed(2) : q.toFixed(4);
}

export function PositionSizeCalculator({
  side = '',
  entryPrice = '',
  stopLoss = '',
  takeProfit = '',
  leverage = 1,
  liveQty = '',
}) {
  const [expanded, setExpanded] = useState(false);
  const [calcMode, setCalcMode] = useState('RISK'); // 'RISK' (Risk -> Qty) | 'QTY' (Qty -> PnL & Margin)
  const [equity, setEquity] = useState('1000');
  const [riskMode, setRiskMode] = useState('PERCENT'); // 'PERCENT' | 'USD'
  const [riskInput, setRiskInput] = useState('1');
  const [manualQty, setManualQty] = useState(() => toPositiveInput(liveQty));
  const [entry, setEntry] = useState(() => toPositiveInput(entryPrice));
  const [stop, setStop] = useState(() => toPositiveInput(stopLoss));
  const [target, setTarget] = useState(() => toPositiveInput(takeProfit));
  const [lev, setLev] = useState(String(leverage || 1));
  const [copiedQty, setCopiedQty] = useState(false);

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
    setEntry(toPositiveInput(entryPrice));
  }, [entryPrice]);

  useEffect(() => {
    setStop(toPositiveInput(stopLoss));
  }, [stopLoss]);

  useEffect(() => {
    setTarget(toPositiveInput(takeProfit));
  }, [takeProfit]);

  useEffect(() => {
    setLev(leverage ? String(leverage) : '1');
  }, [leverage]);

  useEffect(() => {
    setManualQty(toPositiveInput(liveQty));
  }, [liveQty]);

  const calc = useMemo(() => {
    const eqNum = Math.max(0, Number(equity) || 0);
    const riskVal = Math.max(0, Number(riskInput) || 0);
    const manualQtyNum = Math.max(0, Number(manualQty) || 0);
    const entryNum = Math.max(0, Number(entry) || 0);
    const stopNum = Math.max(0, Number(stop) || 0);
    const targetNum = Math.max(0, Number(target) || 0);
    const levNum = Math.max(1, Number(lev) || 1);

    const fallbackSide = side === 'LONG' || side === 'SHORT' ? side : null;
    const direction =
      entryNum > 0 && stopNum > 0 && stopNum !== entryNum
        ? stopNum < entryNum
          ? 'LONG'
          : 'SHORT'
        : entryNum > 0 && targetNum > 0 && targetNum !== entryNum && !fallbackSide
        ? targetNum > entryNum
          ? 'LONG'
          : 'SHORT'
        : fallbackSide;

    const stopEqualsEntry = entryNum > 0 && stopNum > 0 && stopNum === entryNum;
    const stopDist = entryNum > 0 && stopNum > 0 ? Math.abs(entryNum - stopNum) : 0;

    let qty = 0;
    let riskUsd = 0;

    if (calcMode === 'RISK') {
      riskUsd = riskMode === 'PERCENT' ? (eqNum * riskVal) / 100 : riskVal;
      qty = entryNum > 0 && stopDist > 0 && riskUsd > 0 ? riskUsd / stopDist : 0;
    } else {
      qty = manualQtyNum;
      riskUsd = qty > 0 && stopDist > 0 ? qty * stopDist : 0;
    }

    const posValue = qty * entryNum;
    // Bybit initial margin = Position Value / Leverage (+ ~0.06% taker close fee buffer)
    const margin = posValue > 0 ? posValue / levNum : 0;
    const marginWithFee = posValue > 0 ? margin + posValue * 0.0006 : 0;

    const isTargetValid =
      targetNum > 0 &&
      entryNum > 0 &&
      ((direction === 'LONG' && targetNum > entryNum) ||
        (direction === 'SHORT' && targetNum < entryNum) ||
        (!direction && targetNum !== entryNum));

    const rewardDist = isTargetValid ? Math.abs(targetNum - entryNum) : 0;
    const rr = stopDist > 0 && rewardDist > 0 ? rewardDist / stopDist : 0;
    const rewardUsd = qty > 0 && rewardDist > 0 ? qty * rewardDist : 0;

    const stopPct = entryNum > 0 && stopDist > 0 ? (stopDist / entryNum) * 100 : 0;
    const targetPct = entryNum > 0 && rewardDist > 0 ? (rewardDist / entryNum) * 100 : 0;
    const estFeeUsd = posValue > 0 ? posValue * 0.0011 : 0;
    const marginExceeded = eqNum > 0 && marginWithFee > eqNum;
    const invalidTargetSide = targetNum > 0 && direction && !isTargetValid;

    return {
      direction,
      stopEqualsEntry,
      levNum,
      riskUsd,
      qty,
      posValue,
      margin,
      marginWithFee,
      estFeeUsd,
      rr,
      rewardUsd,
      stopPct,
      targetPct,
      marginExceeded,
      invalidTargetSide,
    };
  }, [calcMode, side, equity, riskMode, riskInput, manualQty, entry, stop, target, lev]);

  const handleToggleRiskMode = () => {
    const eqNum = Math.max(0, Number(equity) || 0);
    const cur = Math.max(0, Number(riskInput) || 0);
    if (riskMode === 'PERCENT') {
      if (eqNum > 0 && cur > 0) {
        setRiskInput(((eqNum * cur) / 100).toFixed(2));
      }
      setRiskMode('USD');
    } else {
      if (eqNum > 0 && cur > 0) {
        setRiskInput(((cur / eqNum) * 100).toFixed(2));
      }
      setRiskMode('PERCENT');
    }
  };

  const handleCopyQty = async () => {
    if (calc.qty <= 0) return;
    try {
      await navigator.clipboard.writeText(formatQty(calc.qty));
      setCopiedQty(true);
      setTimeout(() => setCopiedQty(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const riskBarPct =
    calc.rr > 0 ? Math.max(12, Math.min(88, (1 / (1 + calc.rr)) * 100)) : 50;

  return (
    <Card className="p-4 sm:p-5 shadow-card space-y-3 font-sans">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
            <Calculator className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground tracking-tight">
              Pre-Trade Position Size Calculator
            </h3>
            <p className="text-[11px] text-muted-foreground truncate">
              {calc.qty > 0
                ? `Qty: ${formatQty(calc.qty)}${calc.riskUsd > 0 ? ` · SL: -$${calc.riskUsd.toFixed(2)}` : ''}${calc.rewardUsd > 0 ? ` · TP: +$${calc.rewardUsd.toFixed(2)}` : ''}${calc.rr > 0 ? ` · 1:${calc.rr.toFixed(2)}` : ''}`
                : 'Calculate exact Order Qty from Risk, or check SL/TP & Margin by Qty'}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="pt-4 border-t border-border space-y-4">
          {/* Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-surface-low dark:bg-muted border border-border">
              <button
                type="button"
                onClick={() => setCalcMode('RISK')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  calcMode === 'RISK'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                By Risk (Auto Qty)
              </button>
              <button
                type="button"
                onClick={() => setCalcMode('QTY')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  calcMode === 'QTY'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                By Order Qty (Match Bybit)
              </button>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {calcMode === 'RISK'
                ? 'Finds safe Order Qty from your max SL loss'
                : 'Enter exact Bybit Qty to check Margin, SL Loss & TP Profit'}
            </span>
          </div>

          {/* Step 1 & Step 2 Inputs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Step 1: Risk / Qty Budget */}
            <div className="rounded-lg border border-border bg-surface-low/70 dark:bg-muted/40 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {calcMode === 'RISK' ? '1. Your Risk Budget' : '1. Account & Order Qty'}
                </span>
                {calc.riskUsd > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-loss-text tabular-nums">
                    SL Loss: -${calc.riskUsd.toFixed(2)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-muted-foreground">
                    Equity (USDT)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={equity}
                    onChange={(e) => setEquity(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                {calcMode === 'RISK' ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-muted-foreground">
                        Risk ({riskMode === 'PERCENT' ? '%' : '$'})
                      </label>
                      <button
                        type="button"
                        onClick={handleToggleRiskMode}
                        className="text-[10px] font-mono font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Use {riskMode === 'PERCENT' ? '$' : '%'}
                      </button>
                    </div>
                    <input
                      type="number"
                      step="any"
                      value={riskInput}
                      onChange={(e) => setRiskInput(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-muted-foreground">
                      Order Qty (Coins)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={manualQty}
                      onChange={(e) => setManualQty(e.target.value)}
                      placeholder="e.g. 0.01"
                      className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                )}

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
                    className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {calcMode === 'RISK' && riskMode === 'PERCENT' ? (
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-muted-foreground mr-1">Risk:</span>
                    {RISK_PCT_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setRiskInput(pct)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors cursor-pointer ${
                          riskInput === pct
                            ? 'bg-primary text-primary-foreground border-primary font-semibold'
                            : 'bg-card border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                ) : calcMode === 'QTY' && toPositiveInput(liveQty) ? (
                  <button
                    type="button"
                    onClick={() => setManualQty(toPositiveInput(liveQty))}
                    className="text-[10px] font-mono font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Use Bybit Qty ({liveQty})
                  </button>
                ) : (
                  <span className="text-[10px] text-muted-foreground">
                    {calcMode === 'RISK' ? 'Fixed dollar risk' : 'Enter coin quantity'}
                  </span>
                )}

                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground mr-1">Lev:</span>
                  {LEVERAGE_PRESETS.map((x) => (
                    <button
                      key={x}
                      type="button"
                      onClick={() => setLev(x)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors cursor-pointer ${
                        lev === x
                          ? 'bg-primary text-primary-foreground border-primary font-semibold'
                          : 'bg-card border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {x}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 2: Price Levels */}
            <div className="rounded-lg border border-border bg-surface-low/70 dark:bg-muted/40 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Trade Price Levels
                </span>
                {calc.direction && (
                  <Badge variant={calc.direction === 'LONG' ? 'profit' : 'loss'}>
                    {calc.direction}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                    className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-loss-text">
                    Stop Loss
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={stop}
                    onChange={(e) => setStop(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-profit-text">
                    Take Profit
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 px-2.5 rounded-md border border-input bg-card font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground">
                {calc.stopPct > 0 || calc.targetPct > 0
                  ? `${calc.stopPct > 0 ? `SL: -${calc.stopPct.toFixed(2)}%` : 'No SL set'}${calc.targetPct > 0 ? ` · TP: +${calc.targetPct.toFixed(2)}%` : ''}`
                  : 'Enter Entry & Stop Loss (or switch to "By Order Qty" if you have no SL).'}
              </p>
            </div>
          </div>

          {/* Step 3: Exact Order Plan Output */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-primary block">
                  3. Exact Order Plan
                </span>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-xs text-muted-foreground">Order Qty:</span>
                  <span className="text-2xl font-mono font-bold text-foreground tabular-nums">
                    {formatQty(calc.qty)}
                  </span>
                </div>
                {calc.qty > 0 ? (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {calc.riskUsd > 0 && (
                      <>
                        If SL hits (<span className="font-mono text-loss-text">-{calc.stopPct.toFixed(2)}%</span>), you lose{' '}
                        <strong className="font-mono text-loss-text">-${calc.riskUsd.toFixed(2)}</strong>.{' '}
                      </>
                    )}
                    {calc.rewardUsd > 0 && (
                      <>
                        If TP hits (<span className="font-mono text-profit-text">+{calc.targetPct.toFixed(2)}%</span>), you make{' '}
                        <strong className="font-mono text-profit-text">+${calc.rewardUsd.toFixed(2)}</strong>
                        {calc.rr > 0 && (
                          <> (<span className="font-mono text-foreground">1:{calc.rr.toFixed(2)} R:R</span>)</>
                        )}
                        .
                      </>
                    )}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {calcMode === 'RISK'
                      ? 'Enter Entry Price and Stop Loss to calculate Order Qty & TP Profit.'
                      : 'Enter Order Qty and Entry Price to calculate Margin & TP Profit.'}
                  </p>
                )}
              </div>

              {calc.qty > 0 && (
                <button
                  type="button"
                  onClick={handleCopyQty}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-border bg-surface-low hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer self-start sm:self-center shrink-0"
                >
                  {copiedQty ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-profit-text" />
                      <span>Copied Qty</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Qty</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Visual Risk-to-Reward Bar */}
            {calc.qty > 0 && calc.rr > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-loss-text">Risk: -${calc.riskUsd.toFixed(2)} (1R)</span>
                  <span className="font-semibold text-foreground">R:R 1:{calc.rr.toFixed(2)}</span>
                  <span className="text-profit-text">Reward: +${calc.rewardUsd.toFixed(2)} ({calc.rr.toFixed(1)}R)</span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-muted border border-border/60">
                  <div
                    className="h-full bg-loss transition-all duration-300"
                    style={{ width: `${riskBarPct}%` }}
                  />
                  <div
                    className="h-full bg-profit transition-all duration-300"
                    style={{ width: `${100 - riskBarPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Supporting Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="rounded-lg border border-border/70 bg-surface-low p-2.5">
                <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Max Loss (SL)</span>
                <span className="font-mono text-sm font-semibold text-loss-text tabular-nums">
                  {calc.riskUsd > 0 ? `-$${calc.riskUsd.toFixed(2)}` : '—'}
                </span>
              </div>
              <div className="rounded-lg border border-border/70 bg-surface-low p-2.5">
                <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Est. Profit (TP)</span>
                <span className="font-mono text-sm font-semibold text-profit-text tabular-nums">
                  {calc.rewardUsd > 0 ? `+$${calc.rewardUsd.toFixed(2)}` : '—'}
                </span>
              </div>
              <div className="rounded-lg border border-border/70 bg-surface-low p-2.5">
                <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Position Value</span>
                <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                  {calc.posValue > 0 ? `$${calc.posValue.toFixed(2)}` : '—'}
                </span>
              </div>
              <div className="rounded-lg border border-border/70 bg-surface-low p-2.5">
                <span className="block text-[10px] font-semibold text-muted-foreground uppercase">Est. Margin ({calc.levNum}x)</span>
                <span className={`font-mono text-sm font-semibold tabular-nums ${calc.marginExceeded ? 'text-loss-text' : 'text-foreground'}`}>
                  {calc.marginWithFee > 0 ? `$${calc.marginWithFee.toFixed(2)}` : '—'}
                </span>
              </div>
            </div>

            {calc.estFeeUsd > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Note: Est. Margin includes ~0.06% close fee buffer (matching Bybit). Round-trip taker fee is ~<span className="font-mono text-foreground">${calc.estFeeUsd.toFixed(2)}</span>.
              </p>
            )}

            {/* Safety Checks */}
            {calc.stopEqualsEntry && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-warning/15 text-warning text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Stop Loss cannot equal Entry Price. Move Stop Loss away from Entry.</span>
              </div>
            )}

            {calc.marginExceeded && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-loss-surface text-on-loss-surface text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Not enough margin (${calc.marginWithFee.toFixed(2)} needed vs ${Number(equity || 0).toFixed(2)} equity). Lower risk/qty or raise leverage.</span>
              </div>
            )}

            {calc.invalidTargetSide && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-warning/15 text-warning text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Take Profit should be {calc.direction === 'LONG' ? 'above' : 'below'} Entry Price for a {calc.direction} trade.
                </span>
              </div>
            )}

            {calc.rr > 0 && calc.rr < 1.5 && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-warning/15 text-warning text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Low Risk-to-Reward (1:{calc.rr.toFixed(2)}). Consider aiming for at least 1:1.5.</span>
              </div>
            )}

            {calc.qty > 0 && !calc.marginExceeded && !calc.invalidTargetSide && calc.rr >= 1.5 && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-profit-surface/60 text-profit-text text-xs">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Risk and margin look healthy for this setup.</span>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
