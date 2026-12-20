import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBybitCsvText, deduplicateParsedCsvTrades } from '../src/utils/bybitCsvParser.js';

test('parseBybitCsvText handles UTF-8 BOM, metadata header row, quoted commas, and Close Long/Short', () => {
  const csv = [
    '\uFEFFUID: 123456, Exported from Bybit',
    'Contracts,Closing Direction,Closed Size,Entry Price,Exit Price,Closed P&L,Opening Fee,Closing Fee,Trade Time',
    '"BTCUSDT","Close Short",0.532,"46,934.00","46,577.90",169.61,13.73,13.63,"2026-12-20T08:24:38Z"',
    '"SOLUSDT","Close Long",36,"55.48","57.12",56.89,1.10,1.13,"2026-12-18T23:05:13Z"',
    '"UNKNOWN","Close Long",1,"10","11",1,0,0,"2026-12-18T00:00:00Z"',
  ].join('\n');

  const rows = parseBybitCsvText(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].symbol, 'BTCUSDT');
  assert.equal(rows[0].side, 'SHORT');
  assert.equal(rows[0].entryPrice, 46934);
  assert.equal(rows[0].netPnL, 169.61);
  assert.equal(rows[0].fee, 27.36);

  assert.equal(rows[1].symbol, 'SOLUSDT');
  assert.equal(rows[1].side, 'LONG');
  assert.equal(rows[1].netPnL, 56.89);
});

test('parseBybitCsvText rejects unrecognized CSV missing symbol column', () => {
  assert.throws(
    () => parseBybitCsvText('Foo,Bar,Baz,Qux\n1,2,3,4'),
    /missing Symbol \/ Contracts column/
  );
});

test('deduplicateParsedCsvTrades skips existing API trades and preserves identical same-day scalps', () => {
  const csv = [
    'Contracts,Closing Direction,Closed Size,Entry Price,Exit Price,Closed P&L,Trade Time',
    'BTCUSDT,Close Long,0.1,45000,45100,10.00,2026-12-20T10:00:00Z',
    'BTCUSDT,Close Long,0.1,45000,45100,10.00,2026-12-20T10:00:00Z',
  ].join('\n');

  const parsed = parseBybitCsvText(csv);
  const existing = [
    {
      id: 'api-order-1',
      symbol: 'BTCUSDT',
      side: 'LONG',
      dateClosed: '2026-12-20',
      qty: 0.1,
      entryPrice: 45000,
      exitPrice: 45100,
      netPnL: 10.0,
    },
  ];

  // One matches existing API trade, the second identical scalp is preserved
  const firstRun = deduplicateParsedCsvTrades(parsed, existing);
  assert.equal(firstRun.length, 1);
  assert.ok(firstRun[0].id.startsWith('bybit_csv_'));

  // Re-importing the same CSV again skips both
  const secondRun = deduplicateParsedCsvTrades(parsed, [...existing, ...firstRun]);
  assert.equal(secondRun.length, 0);
});
