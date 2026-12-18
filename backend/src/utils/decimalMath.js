import Decimal from 'decimal.js';

/**
 * Computes trade net P&L with Decimal precision
 * Formula: (exit - entry) * quantity * (+1 long, -1 short) - fees
 */
export function calculateNetPnL({ entry, exit, quantity, direction, fees = 0 }) {
  const entryD = new Decimal(entry);
  const exitD = new Decimal(exit);
  const qtyD = new Decimal(quantity);
  const feesD = new Decimal(fees || 0);
  const multiplier = direction?.toUpperCase() === 'SHORT' ? -1 : 1;

  const diff = exitD.minus(entryD).times(multiplier);
  const gross = diff.times(qtyD);
  return gross.minus(feesD).toFixed(2);
}

/**
 * Computes R-multiple: net P&L / planned risk
 * Planned risk = |entry - stop| * quantity
 */
export function calculateRMultiple({ netPnL, entry, stopLoss, quantity }) {
  if (!stopLoss || Number(stopLoss) <= 0) return null;

  const entryD = new Decimal(entry);
  const stopD = new Decimal(stopLoss);
  const qtyD = new Decimal(quantity);

  const plannedRisk = entryD.minus(stopD).abs().times(qtyD);
  if (plannedRisk.isZero()) return null;

  const pnlD = new Decimal(netPnL);
  return pnlD.dividedBy(plannedRisk).toFixed(2);
}

/**
 * Enriches trades with R-multiple values.
 * Uses explicit stopLoss-based rMultiple when available, and falls back to
 * empirical 1R baseline (average losing trade size) for exchange-synced trades.
 */
export function enrichTradesWithRMultiple(tradesList = []) {
  if (!Array.isArray(tradesList) || tradesList.length === 0) return [];

  let grossLoss = new Decimal(0);
  let lossCount = 0;

  for (const t of tradesList) {
    const pnl = new Decimal(t.netPnL || 0);
    if (pnl.lessThan(0)) {
      grossLoss = grossLoss.plus(pnl.abs());
      lossCount++;
    }
  }

  const averageLoss = lossCount > 0 ? grossLoss.dividedBy(lossCount) : new Decimal(0);

  return tradesList.map((t) => {
    const existingR = t.rMultiple !== null && t.rMultiple !== undefined && t.rMultiple !== '' && !isNaN(Number(t.rMultiple))
      ? Number(t.rMultiple)
      : null;

    if (existingR !== null) {
      return { ...t, rMultiple: existingR, rSource: t.rSource || 'stop_loss' };
    }

    const entry = t.entry ?? t.entryPrice;
    const quantity = t.quantity ?? t.qty;
    if (t.stopLoss && Number(t.stopLoss) > 0 && entry && quantity) {
      const computed = calculateRMultiple({
        netPnL: t.netPnL || 0,
        entry,
        stopLoss: t.stopLoss,
        quantity,
      });
      if (computed !== null) {
        return { ...t, rMultiple: Number(computed), rSource: 'stop_loss' };
      }
    }

    if (averageLoss.greaterThan(0)) {
      const pnl = new Decimal(t.netPnL || 0);
      const estimatedR = Number(pnl.dividedBy(averageLoss).toFixed(2));
      return { ...t, rMultiple: estimatedR, rSource: 'baseline_1r' };
    }

    return { ...t, rMultiple: null, rSource: 'none' };
  });
}

