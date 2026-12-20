import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGuardrailStatus } from '../src/utils/guardrails.js';

test('evaluateGuardrailStatus detects daily loss, trade count, and streak breaches', () => {
  const rules = {
    dailyMaxLoss: 100,
    maxTradesPerDay: 3,
    maxConsecutiveLosses: 2,
    strategyDrawdownAlert: 300,
    enabled: true,
  };

  const trades = [
    { dateClosed: '2026-12-20', closedTime: 1000, netPnL: 20 },
    { dateClosed: '2026-12-20', closedTime: 2000, netPnL: -60 },
    { dateClosed: '2026-12-20', closedTime: 3000, netPnL: -70 },
  ];

  const res = evaluateGuardrailStatus(trades, [], rules, '2026-12-20');
  assert.equal(res.level, 'breached');
  assert.equal(res.todayLoss, 110);
  assert.equal(res.todayCount, 3);
  assert.equal(res.trailingLosses, 2);
  assert.equal(res.breaches.length, 3);
});

test('evaluateGuardrailStatus reports warning at >= 75% and disabled when turned off', () => {
  const rules = {
    dailyMaxLoss: 100,
    maxTradesPerDay: 10,
    maxConsecutiveLosses: 5,
    strategyDrawdownAlert: 500,
    enabled: true,
  };

  const trades = [{ dateClosed: '2026-12-20', closedTime: 1000, netPnL: -80 }];
  const warn = evaluateGuardrailStatus(trades, [], rules, '2026-12-20');
  assert.equal(warn.level, 'warning');
  assert.equal(warn.breaches.length, 0);

  const off = evaluateGuardrailStatus(trades, [], { ...rules, enabled: false }, '2026-12-20');
  assert.equal(off.level, 'disabled');
});
