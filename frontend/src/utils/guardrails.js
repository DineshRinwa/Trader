import { formatCurrency } from './formatters.js';

export function getTodayDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function evaluateGuardrailStatus(
  trades = [],
  patternProfiles = [],
  rules = null,
  todayKey = getTodayDateKey(),
  livePositions = []
) {
  const r = rules || {
    dailyMaxLoss: 150,
    maxTradesPerDay: 5,
    maxConsecutiveLosses: 3,
    strategyDrawdownAlert: 500,
    enabled: true,
  };

  const todayTrades = trades
    .filter((t) => t.dateClosed === todayKey)
    .sort((a, b) => {
      const ta = Number(a.closedTime || (a.createdAt ? new Date(a.createdAt).getTime() : 0));
      const tb = Number(b.closedTime || (b.createdAt ? new Date(b.createdAt).getTime() : 0));
      return ta - tb;
    });

  const realizedTodayPnL = todayTrades.reduce((sum, t) => sum + (Number(t.netPnL) || 0), 0);
  const positionsArr = Array.isArray(livePositions) ? livePositions : [];
  const liveUnrealizedPnL = positionsArr.reduce(
    (sum, pos) => sum + (Number(pos?.unrealisedPnl ?? pos?.unrealizedPnl ?? 0) || 0),
    0
  );
  const openPositionCount = positionsArr.length;
  const closedTodayCount = todayTrades.length;

  const todayPnL = realizedTodayPnL + liveUnrealizedPnL;
  const todayLoss = todayPnL < 0 ? Math.abs(todayPnL) : 0;
  const todayCount = closedTodayCount + openPositionCount;

  let trailingLosses = 0;
  for (let i = todayTrades.length - 1; i >= 0; i--) {
    if ((Number(todayTrades[i].netPnL) || 0) < 0) trailingLosses += 1;
    else break;
  }

  const maxStrategyDrawdown = patternProfiles.reduce(
    (max, item) => Math.max(max, Math.abs(Number(item?.metrics?.maxDrawdown || 0))),
    0
  );

  const lossRatio = r.dailyMaxLoss > 0 ? todayLoss / r.dailyMaxLoss : 0;
  const tradesRatio = r.maxTradesPerDay > 0 ? todayCount / r.maxTradesPerDay : 0;
  const streakRatio = r.maxConsecutiveLosses > 0 ? trailingLosses / r.maxConsecutiveLosses : 0;
  const ddRatio = r.strategyDrawdownAlert > 0 ? maxStrategyDrawdown / r.strategyDrawdownAlert : 0;

  const breaches = [];
  if (r.enabled) {
    if (lossRatio >= 1) breaches.push(`Daily max loss limit (${formatCurrency(r.dailyMaxLoss)}) reached`);
    if (tradesRatio >= 1) breaches.push(`Max trades per day (${r.maxTradesPerDay}) reached`);
    if (streakRatio >= 1) breaches.push(`Max consecutive losses (${r.maxConsecutiveLosses}) reached`);
    if (ddRatio >= 1) breaches.push(`Strategy drawdown alert (${formatCurrency(r.strategyDrawdownAlert)}) hit`);
  }

  const maxRatio = Math.max(lossRatio, tradesRatio, streakRatio, ddRatio);
  const level = !r.enabled ? 'disabled' : breaches.length > 0 ? 'breached' : maxRatio >= 0.75 ? 'warning' : 'safe';

  return {
    todayKey,
    todayPnL,
    realizedTodayPnL,
    liveUnrealizedPnL,
    todayLoss,
    todayCount,
    closedTodayCount,
    openPositionCount,
    trailingLosses,
    maxStrategyDrawdown,
    lossRatio,
    tradesRatio,
    streakRatio,
    ddRatio,
    breaches,
    level,
  };
}
