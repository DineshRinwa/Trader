import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNetPnL, calculateRMultiple } from '../src/utils/decimalMath.js';

test('calculateNetPnL computes LONG trade net P&L accurately', () => {
  const pnl = calculateNetPnL({
    entry: 44000,
    exit: 44500,
    quantity: 0.2,
    direction: 'LONG',
    fees: 8.85,
  });
  assert.equal(pnl, '91.15');
});

test('calculateNetPnL computes SHORT trade net P&L accurately', () => {
  const pnl = calculateNetPnL({
    entry: 46934,
    exit: 46577.9,
    quantity: 0.532,
    direction: 'SHORT',
    fees: 19.833,
  });
  assert.equal(pnl, '169.61');
});

test('calculateRMultiple computes R-multiple and handles missing stopLoss', () => {
  const r = calculateRMultiple({
    netPnL: 200,
    entry: 100,
    stopLoss: 95,
    quantity: 20,
  });
  assert.equal(r, '2.00');

  assert.equal(
    calculateRMultiple({ netPnL: 100, entry: 100, stopLoss: null, quantity: 1 }),
    null
  );
  assert.equal(
    calculateRMultiple({ netPnL: 100, entry: 100, stopLoss: 100, quantity: 1 }),
    null
  );
});
