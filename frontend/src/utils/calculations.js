import Decimal from 'decimal.js';

/**
 * Computes individual trade net P&L
 * Formula: (exit - entry) * quantity * (+1 long, -1 short) - fees
 */
export function calculateTradeNetPnL({ entry, exit, quantity, direction, fees = 0 }) {
  try {
    const entryD = new Decimal(entry || 0);
    const exitD = new Decimal(exit || 0);
    const qtyD = new Decimal(quantity || 0);
    const feesD = new Decimal(fees || 0);
    const dirMultiplier = direction?.toUpperCase() === 'SHORT' ? -1 : 1;

    const diff = exitD.minus(entryD).times(dirMultiplier);
    const gross = diff.times(qtyD);
    return gross.minus(feesD).toNumber();
  } catch (err) {
    console.error('Error calculating trade net PnL:', err);
    return 0;
  }
}

/**
 * Computes R-multiple: net P&L / planned risk
 * Planned risk = |entry - stop| * quantity
 */
export function calculateRMultiple({ netPnL, entry, stopLoss, quantity }) {
  try {
    if (!stopLoss || Number(stopLoss) <= 0) return null;
    const entryD = new Decimal(entry || 0);
    const stopD = new Decimal(stopLoss || 0);
    const qtyD = new Decimal(quantity || 0);

    const riskPerShare = entryD.minus(stopD).abs();
    const plannedRisk = riskPerShare.times(qtyD);

    if (plannedRisk.isZero()) return null;

    const pnlD = new Decimal(netPnL || 0);
    return pnlD.dividedBy(plannedRisk).toNumber();
  } catch (err) {
    console.error('Error calculating R-Multiple:', err);
    return null;
  }
}

/**
 * Calculates aggregated performance metrics across a dataset of trades
 * strictly matching PRD Section 8.2
 */
export function calculatePerformanceMetrics(trades = []) {
  if (!trades || trades.length === 0) {
    return {
      totalTrades: 0,
      netPnL: 0,
      winRate: 0,
      winningTrades: 0,
      losingTrades: 0,
      breakEvenTrades: 0,
      averageWin: 0,
      averageLoss: 0,
      profitFactor: null,
      expectancy: 0,
      averageR: 0,
      maxDrawdown: 0,
      longestLosingStreak: 0,
      currentLosingStreak: 0,
      grossProfit: 0,
      grossLoss: 0,
      longTrades: 0,
      shortTrades: 0,
      recentBars: [],
      rBuckets: [0, 0, 0, 0, 0],
    };
  }

  let totalPnL = new Decimal(0);
  let grossProfit = new Decimal(0);
  let grossLoss = new Decimal(0);
  let winCount = 0;
  let lossCount = 0;
  let breakEvenCount = 0;
  let longCount = 0;
  let shortCount = 0;
  let totalR = new Decimal(0);
  let rCount = 0;
  const resolvedRs = [];

  // Track drawdown & losing streaks
  let runningPeak = new Decimal(0);
  let cumulative = new Decimal(0);
  let maxDrawdown = new Decimal(0);
  let currentLosingStreak = 0;
  let longestLosingStreak = 0;

  // Ensure trades are sorted in ascending date order for streaks and drawdown
  const sortedTrades = [...trades].sort((a, b) => {
    const dateDiff = new Date(a.dateClosed) - new Date(b.dateClosed);
    if (dateDiff !== 0) return dateDiff;
    return String(a.closedTime || a.createdAt || '').localeCompare(String(b.closedTime || b.createdAt || ''));
  });
  const tradesMissingR = [];

  for (const trade of sortedTrades) {
    const dir = String(trade.direction || trade.side || '').toUpperCase();
    if (dir === 'LONG' || dir === 'BUY') longCount++;
    else if (dir === 'SHORT' || dir === 'SELL') shortCount++;

    const pnl = new Decimal(trade.netPnL || 0);
    totalPnL = totalPnL.plus(pnl);
    cumulative = cumulative.plus(pnl);

    // Peak & Drawdown
    if (cumulative.greaterThan(runningPeak)) {
      runningPeak = cumulative;
    }
    const currentDrawdown = runningPeak.minus(cumulative);
    if (currentDrawdown.greaterThan(maxDrawdown)) {
      maxDrawdown = currentDrawdown;
    }

    // Win / Loss / Break-even & Streaks
    if (pnl.greaterThan(0)) {
      winCount++;
      grossProfit = grossProfit.plus(pnl);
      currentLosingStreak = 0;
    } else if (pnl.lessThan(0)) {
      lossCount++;
      grossLoss = grossLoss.plus(pnl.abs());
      currentLosingStreak++;
      if (currentLosingStreak > longestLosingStreak) {
        longestLosingStreak = currentLosingStreak;
      }
    } else {
      breakEvenCount++;
      currentLosingStreak = 0;
    }

    const explicitR =
      trade.rMultiple !== null && trade.rMultiple !== undefined && trade.rMultiple !== '' && !isNaN(Number(trade.rMultiple))
        ? Number(trade.rMultiple)
        : calculateRMultiple({
            netPnL: trade.netPnL || 0,
            entry: trade.entry ?? trade.entryPrice,
            stopLoss: trade.stopLoss,
            quantity: trade.quantity ?? trade.qty,
          });

    if (explicitR !== null && !isNaN(explicitR)) {
      totalR = totalR.plus(new Decimal(explicitR));
      resolvedRs.push(explicitR);
      rCount++;
    } else {
      tradesMissingR.push(pnl);
    }
  }

  const totalTrades = trades.length;
  const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
  const lossRate = totalTrades > 0 ? (lossCount / totalTrades) : 0;

  const averageWin = winCount > 0 ? grossProfit.dividedBy(winCount).toNumber() : 0;
  const averageLoss = lossCount > 0 ? grossLoss.dividedBy(lossCount).toNumber() : 0;

  // Fallback for exchange-synced trades without explicit stopLoss:
  // Use empirical 1R baseline = average losing trade size
  if (tradesMissingR.length > 0 && averageLoss > 0) {
    const avgLossD = new Decimal(averageLoss);
    for (const pnl of tradesMissingR) {
      const rVal = pnl.dividedBy(avgLossD).toNumber();
      totalR = totalR.plus(pnl.dividedBy(avgLossD));
      resolvedRs.push(rVal);
      rCount++;
    }
  }

  // 5-bucket R distribution: [<= -1.5R, -1.5..-0.25R, -0.25..+0.25R, +0.25..+1.5R, >= +1.5R]
  const rBuckets = [0, 0, 0, 0, 0];
  for (const rVal of resolvedRs) {
    if (rVal <= -1.5) rBuckets[0]++;
    else if (rVal < -0.25) rBuckets[1]++;
    else if (rVal <= 0.25) rBuckets[2]++;
    else if (rVal < 1.5) rBuckets[3]++;
    else rBuckets[4]++;
  }

  const recentBars = sortedTrades.slice(-10).map((t) => Number(t.netPnL || 0));

  const profitFactor = grossLoss.greaterThan(0)
    ? grossProfit.dividedBy(grossLoss).toNumber()
    : grossProfit.greaterThan(0) ? Infinity : null;

  // Expectancy = (win rate * average win) - (loss rate * average loss)
  const expectancy = ((winRate / 100) * averageWin) - (lossRate * averageLoss);

  const averageR = rCount > 0 ? totalR.dividedBy(rCount).toNumber() : null;
  const oneRBaseline = averageLoss > 0 ? averageLoss : null;

  return {
    totalTrades,
    netPnL: totalPnL.toNumber(),
    winRate,
    winningTrades: winCount,
    losingTrades: lossCount,
    breakEvenTrades: breakEvenCount,
    averageWin,
    averageLoss,
    profitFactor,
    expectancy,
    averageR,
    oneRBaseline,
    maxDrawdown: maxDrawdown.toNumber(),
    longestLosingStreak,
    currentLosingStreak,
    grossProfit: grossProfit.toNumber(),
    grossLoss: grossLoss.toNumber(),
    longTrades: longCount,
    shortTrades: shortCount,
    recentBars,
    rBuckets,
  };
}

/**
 * Calculates Strategy Edge Verdict, Drawdown, Profit Factor, and Rule Compliance
 */
export function calculateStrategyEdge(trades = []) {
  const metrics = calculatePerformanceMetrics(trades);

  let rulesFollowedCount = 0;
  let ruleViolationCount = 0;

  for (const t of trades) {
    if (t.notes?.includes('[Rule Violation]') || t.notes?.includes('[Rule Broken]')) {
      ruleViolationCount++;
    } else {
      rulesFollowedCount++;
    }
  }

  const rulesComplianceRate =
    trades.length > 0 ? (rulesFollowedCount / trades.length) * 100 : 100;

  const rewardToRisk =
    metrics.averageLoss > 0
      ? metrics.averageWin / metrics.averageLoss
      : metrics.averageWin > 0
      ? Infinity
      : 0;

  // Determine institutional edge verdict
  let verdict = {
    code: 'NO_DATA',
    label: 'No Data',
    description: 'No trades logged with this strategy yet.',
    variant: 'muted',
    color: 'text-muted-foreground bg-secondary border-border',
  };

  if (metrics.totalTrades > 0) {
    if (metrics.totalTrades < 15) {
      verdict = {
        code: 'INSUFFICIENT_SAMPLE',
        label: 'Inconclusive (Sample < 15)',
        description: 'Sample size too small to confirm statistical edge.',
        variant: 'warning',
        color: 'text-muted-foreground bg-secondary border-border',
      };
    } else if (metrics.profitFactor >= 1.5 && metrics.expectancy > 0 && metrics.totalTrades >= 30) {
      verdict = {
        code: 'VERIFIED_EDGE',
        label: 'Verified Edge (Proven)',
        description: 'Statistically validated positive expectancy and high profit factor.',
        variant: 'success',
        color: 'text-profit bg-profit/10 border-profit/25',
      };
    } else if (metrics.expectancy > 0) {
      verdict = {
        code: 'DEVELOPING_EDGE',
        label: 'Developing Edge (Positive)',
        description: 'Positive expectancy but requires more trade volume.',
        variant: 'info',
        color: 'text-foreground bg-secondary border-border',
      };
    } else {
      verdict = {
        code: 'NEGATIVE_EDGE',
        label: 'Negative Edge (Avoid / Review)',
        description: 'Negative mathematical expectancy. Setup is draining capital.',
        variant: 'danger',
        color: 'text-destructive bg-destructive/10 border-destructive/30',
      };
    }
  }

  return {
    ...metrics,
    passCount: metrics.winningTrades,
    failCount: metrics.losingTrades,
    passRate: metrics.winRate,
    rewardToRisk,
    rulesFollowedCount,
    ruleViolationCount,
    rulesComplianceRate,
    verdict,
  };
}

