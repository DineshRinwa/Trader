import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTradeNetPnL,
  calculateRMultiple,
  calculatePerformanceMetrics,
} from '../src/utils/calculations.js';
import { formatCurrency, formatUsdt } from '../src/utils/formatters.js';

test('calculateTradeNetPnL and calculateRMultiple match expected math', () => {
  const pnl = calculateTradeNetPnL({
    entry: 55.48,
    exit: 57.12,
    quantity: 36,
    direction: 'LONG',
    fees: 2.15,
  });
  assert.equal(Number(pnl.toFixed(2)), 56.89);

  const r = calculateRMultiple({
    netPnL: 150,
    entry: 100,
    stopLoss: 90,
    quantity: 5,
  });
  assert.equal(r, 3);
});

test('calculatePerformanceMetrics computes win rate, drawdown, and streaks', () => {
  const sampleTrades = [
    { dateClosed: '2026-12-10', netPnL: 200 },
    { dateClosed: '2026-12-11', netPnL: -50 },
    { dateClosed: '2026-12-12', netPnL: -50 },
    { dateClosed: '2026-12-13', netPnL: 100 },
  ];
  const m = calculatePerformanceMetrics(sampleTrades);
  assert.equal(m.totalTrades, 4);
  assert.equal(m.netPnL, 200);
  assert.equal(m.winningTrades, 2);
  assert.equal(m.losingTrades, 2);
  assert.equal(m.winRate, 50);
  assert.equal(m.profitFactor, 3);
  assert.equal(m.maxDrawdown, 100);
  assert.equal(m.longestLosingStreak, 2);
  assert.equal(m.oneRBaseline, 50);
});

test('formatCurrency and formatUsdt format amounts properly', () => {
  assert.equal(formatCurrency(169.61), '+$169.61');
  assert.equal(formatCurrency(-45.5), '-$45.50');
  assert.equal(formatUsdt(1250.45), '1,250.45 USDT');
});
