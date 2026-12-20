import crypto from 'node:crypto';

export function parseCsvRow(line) {
  const cols = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols.map((c) => c.replace(/^["']+|["']+$/g, '').trim());
}

function parseCsvNum(val) {
  if (!val) return 0;
  const num = parseFloat(String(val).replace(/,/g, '').replace(/\s*USDT$/i, '').trim());
  return Number.isFinite(num) ? num : 0;
}

function parseSide(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('short')) return 'SHORT';
  if (s.includes('long')) return 'LONG';
  return s.includes('buy') ? 'LONG' : 'SHORT';
}

export function parseBybitCsvText(csvContent) {
  if (!csvContent || typeof csvContent !== 'string') {
    throw new Error('CSV content is required');
  }

  const cleaned = csvContent.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must contain a header and at least one data row');
  }

  const symbolAliases = ['symbol', 'contracts', 'contract', 'pair', 'market', 'instrument', 'coin'];
  let headerRowIdx = -1;
  let headers = [];
  const scanLimit = Math.min(lines.length - 1, 10);
  for (let r = 0; r < scanLimit; r++) {
    const candidate = parseCsvRow(lines[r]).map((h) => h.toLowerCase());
    if (candidate.some((h) => symbolAliases.some((a) => h.includes(a)))) {
      headerRowIdx = r;
      headers = candidate;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error('Unrecognized CSV format: missing Symbol / Contracts column.');
  }

  const findIndex = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const symbolIdx = findIndex(symbolAliases);
  const sideIdx = findIndex(['closing direction', 'direction', 'side', 'action', 'type']);
  const qtyIdx = findIndex(['closed size', 'qty', 'quantity', 'size', 'filled qty']);
  const entryIdx = findIndex(['entry price', 'avg entry price', 'entry']);
  const exitIdx = findIndex(['exit price', 'avg exit price', 'exit']);
  const pnlIdx = findIndex(['closed p&l', 'closed pnl', 'realized pnl', 'pnl']);
  const openFeeIdx = findIndex(['opening fee', 'open fee']);
  const closeFeeIdx = findIndex(['closing fee', 'close fee']);
  const feeIdx = findIndex(['fee paid', 'trading fee', 'fee']);
  const timeIdx = findIndex(['trade time', 'created time', 'time', 'date']);
  const orderIdIdx = findIndex(['order no', 'order id', 'trade id', 'id']);

  const parsedTrades = [];
  for (let i = headerRowIdx + 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    if (cols.length < 4) continue;

    const symbol = (symbolIdx !== -1 ? cols[symbolIdx] : '').toUpperCase().trim();
    if (!symbol || symbol === 'UNKNOWN') continue;

    const side = parseSide(sideIdx !== -1 ? cols[sideIdx] : 'Buy');
    const qty = parseCsvNum(qtyIdx !== -1 ? cols[qtyIdx] : '0');
    const entryPrice = parseCsvNum(entryIdx !== -1 ? cols[entryIdx] : '0');
    const exitPrice = parseCsvNum(exitIdx !== -1 ? cols[exitIdx] : '0');
    const closedPnl = parseCsvNum(pnlIdx !== -1 ? cols[pnlIdx] : '0');
    const openFee = openFeeIdx !== -1 ? Math.abs(parseCsvNum(cols[openFeeIdx])) : 0;
    const closeFee = closeFeeIdx !== -1 ? Math.abs(parseCsvNum(cols[closeFeeIdx])) : 0;
    const totalFee =
      openFee > 0 || closeFee > 0
        ? Number((openFee + closeFee).toFixed(4))
        : feeIdx !== -1
          ? Math.abs(parseCsvNum(cols[feeIdx]))
          : 0;
    const rawOrderId = orderIdIdx !== -1 && cols[orderIdIdx] ? cols[orderIdIdx] : '';
    const rawTime = timeIdx !== -1 ? cols[timeIdx] : new Date().toISOString();

    const parsedDate = new Date(rawTime);
    const dateClosed = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];
    const timeClosed = !Number.isNaN(parsedDate.getTime()) ? parsedDate.toLocaleTimeString() : '12:00:00 PM';

    const fingerprintBase = [
      symbol,
      side,
      dateClosed,
      timeClosed,
      entryPrice.toFixed(4),
      exitPrice.toFixed(4),
      qty.toFixed(4),
      closedPnl.toFixed(2),
    ].join('|');

    parsedTrades.push({
      rawOrderId,
      fingerprintBase,
      exchange: 'Bybit',
      symbol,
      side,
      qty,
      entryPrice,
      exitPrice,
      closedPnl,
      netPnL: Number(closedPnl.toFixed(2)),
      fee: totalFee,
      openFee: openFee || undefined,
      closeFee: closeFee || undefined,
      dateClosed,
      timeClosed,
      source: 'bybit_csv_import',
    });
  }

  if (parsedTrades.length === 0) {
    throw new Error('No valid trade rows found in CSV.');
  }

  return parsedTrades;
}

export function deduplicateParsedCsvTrades(parsedTrades, existingArchive = []) {
  const existingIds = new Set(existingArchive.map((t) => String(t.id)));
  const remainingExisting = existingArchive.map((t) => ({
    symbol: String(t.symbol || '').toUpperCase(),
    side: String(t.side || '').toUpperCase(),
    dateClosed: String(t.dateClosed || ''),
    qty: Number(t.qty ?? t.quantity ?? 0) || 0,
    entryPrice: Number(t.entryPrice ?? t.entry ?? 0) || 0,
    exitPrice: Number(t.exitPrice ?? t.exit ?? 0) || 0,
    netPnL: Number(t.netPnL ?? 0) || 0,
    used: false,
  }));

  const isSameDayOrAdjacent = (a, b) => {
    if (!a || !b) return true;
    const ta = new Date(a).getTime();
    const tb = new Date(b).getTime();
    if (Number.isNaN(ta) || Number.isNaN(tb)) return a === b;
    return Math.abs(ta - tb) <= 24 * 60 * 60 * 1000;
  };

  const occurrenceCounts = new Map();
  const uniqueTradesToArchive = [];

  for (const item of parsedTrades) {
    const occ = (occurrenceCounts.get(item.fingerprintBase) || 0) + 1;
    occurrenceCounts.set(item.fingerprintBase, occ);

    const id =
      item.rawOrderId ||
      `bybit_csv_${crypto
        .createHash('sha256')
        .update(`${item.fingerprintBase}|${occ}`)
        .digest('hex')
        .slice(0, 16)}`;

    if (existingIds.has(String(id))) {
      continue;
    }

    const fallbackMatch = remainingExisting.find(
      (ex) =>
        !ex.used &&
        ex.symbol === item.symbol &&
        ex.side === item.side &&
        isSameDayOrAdjacent(ex.dateClosed, item.dateClosed) &&
        Math.abs(ex.qty - item.qty) <= 1e-6 &&
        Math.abs(ex.entryPrice - item.entryPrice) <= 1e-4 &&
        Math.abs(ex.exitPrice - item.exitPrice) <= 1e-4 &&
        Math.abs(ex.netPnL - item.netPnL) <= 0.02
    );

    if (fallbackMatch) {
      fallbackMatch.used = true;
      continue;
    }

    const { rawOrderId: _raw, fingerprintBase: _fp, ...tradeRecord } = item;
    uniqueTradesToArchive.push({ id, ...tradeRecord });
    existingIds.add(String(id));
  }

  return uniqueTradesToArchive;
}
