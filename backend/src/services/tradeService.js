import { eq, and, desc, sql, gte, lte } from 'drizzle-orm';
import { db } from '../config/db.js';
import { trades } from '../db/schema/trades.js';
import { tradeJournals } from '../db/schema/tradeJournals.js';
import { calculateNetPnL, calculateRMultiple, enrichTradesWithRMultiple } from '../utils/decimalMath.js';
import { bybitService } from './bybitService.js';

export const tradeService = {
  /**
   * Retrieves trades with optional pattern and date filtering.
   * Merges database trades with permanent archived Bybit trades with offline fallback.
   */
  async getAll({ patternId, startDate, endDate } = {}) {
    let dbList = [];
    try {
      let conditions = [];

      if (patternId && patternId !== 'ALL') {
        conditions.push(eq(trades.patternId, patternId));
      }
      if (startDate) {
        conditions.push(gte(trades.dateClosed, startDate));
      }
      if (endDate) {
        conditions.push(lte(trades.dateClosed, endDate));
      }

      let query = db.select().from(trades);
      if (conditions.length > 0) {
        query = query.where(and(...conditions));
      }

      dbList = await query.orderBy(desc(trades.dateClosed), desc(trades.createdAt));
    } catch (dbErr) {
      console.warn('[TradeService] Database query failed or offline, using archive data:', dbErr.message);
    }

    // Load permanent archive trades (synced from PostgreSQL trades table)
    await bybitService.ensureArchiveLoaded();
    const archived = bybitService.loadArchive();
    const tradeMap = new Map();

    // Map archived trades
    archived.forEach((t) => {
      const entryNum = Number(t.entryPrice || t.entry || 0);
      const qtyNum = Number(t.qty || t.quantity || 0);
      const leverageNum = Number(t.leverage || t.rawBybit?.leverage || 1) || 1;
      const positionValue = Number(t.rawBybit?.cumEntryValue || entryNum * qtyNum || 0);
      const margin = leverageNum > 0 ? Number((positionValue / leverageNum).toFixed(2)) : 0;
      const openTime = Number(t.openTime || 0) || null;
      const closedTime = Number(t.closedTime || t.rawBybit?.updatedTime || 0) || null;
      const openFee = Number(t.openFee ?? t.rawBybit?.openFee ?? 0);
      const closeFee = Number(t.closeFee ?? t.rawBybit?.closeFee ?? 0);
      const fundingFee = Number(t.fundingFee || 0);
      const totalFee = Number((openFee + closeFee || Number(t.fee || t.fees || 0)).toFixed(4));
      const execType = t.execType || t.rawBybit?.execType || 'Trade';
      const isLiquidated = execType === 'BustTrade' || execType === 'AdlTrade';
      const resolvedLiqPrice =
        t.liqPrice ??
        t.rawBybit?.liqPrice ??
        (isLiquidated ? Number(t.exitPrice || t.exit || t.rawBybit?.avgExitPrice || 0) || null : null);

      tradeMap.set(t.id, {
        id: t.id,
        patternId: t.patternId || null,
        symbol: t.symbol,
        direction: t.side || t.direction || 'LONG',
        dateClosed: t.dateClosed,
        timeClosed: t.timeClosed || null,
        openTime,
        closedTime,
        entry: String(entryNum),
        exit: String(t.exitPrice || t.exit || 0),
        quantity: String(qtyNum),
        fees: String(totalFee),
        openFee: Number(openFee.toFixed(4)),
        closeFee: Number(closeFee.toFixed(4)),
        fundingFee: Number(fundingFee.toFixed(4)),
        stopLoss: t.stopLoss ?? null,
        target: t.target ?? null,
        liqPrice: resolvedLiqPrice,
        execType,
        isLiquidated,
        leverage: leverageNum,
        tradeMode:
          t.tradeMode ||
          (Number(t.rawBybit?.tradeMode) === 1 || t.rawBybit?.isIsolated === true ? 'Isolated' : 'Cross'),
        margin,
        positionValue: Number(positionValue.toFixed(2)),
        orderType: t.orderType || t.rawBybit?.orderType || 'Market',
        rMultiple: t.rMultiple ?? null,
        netPnL: Number(t.netPnL) || 0,
        roi: t.roi || 0,
        source: t.source || 'bybit_archive',
      });
    });

    // DB trades take precedence (preserve patterns and custom notes; map Bybit rows by externalId to avoid duplicates)
    (dbList || []).forEach((t) => {
      if (t.externalId) {
        const existing = tradeMap.get(t.externalId) || {};
        tradeMap.set(t.externalId, {
          ...existing,
          id: t.externalId,
          patternId: t.patternId || existing.patternId || null,
          notes: t.notes ?? existing.notes,
        });
      } else {
        tradeMap.set(t.id, t);
      }
    });

    let journalPatternMap = new Map();
    let journalRuleMap = new Map();
    try {
      const journalRows = await db
        .select({
          orderKey: tradeJournals.orderKey,
          tradeId: tradeJournals.tradeId,
          bybitOrderId: tradeJournals.bybitOrderId,
          patternId: tradeJournals.patternId,
          followedPlan: tradeJournals.followedPlan,
        })
        .from(tradeJournals);
      for (const j of journalRows) {
        const keys = [];
        if (j.tradeId) keys.push(String(j.tradeId));
        if (j.bybitOrderId) keys.push(String(j.bybitOrderId));
        if (j.orderKey) {
          keys.push(String(j.orderKey));
          if (String(j.orderKey).startsWith('TRADE:')) {
            keys.push(String(j.orderKey).slice(6));
          }
        }
        for (const k of keys) {
          if (j.patternId) journalPatternMap.set(k, j.patternId);
          if (typeof j.followedPlan === 'boolean') journalRuleMap.set(k, j.followedPlan);
        }
      }
    } catch {
      // Ignore if offline
    }

    let combined = Array.from(tradeMap.values()).map((t) => {
      const idKey = String(t.id);
      const tradeKey = `TRADE:${t.id}`;
      const linkedPatternId =
        t.patternId ||
        journalPatternMap.get(idKey) ||
        journalPatternMap.get(tradeKey) ||
        null;
      const linkedRule =
        typeof t.followedRules === 'boolean'
          ? t.followedRules
          : journalRuleMap.get(idKey) ?? journalRuleMap.get(tradeKey) ?? undefined;
      return {
        ...t,
        ...(linkedPatternId ? { patternId: linkedPatternId } : {}),
        ...(typeof linkedRule === 'boolean' ? { followedRules: linkedRule } : {}),
      };
    });

    if (patternId && patternId !== 'ALL') {
      combined = combined.filter((t) => t.patternId === patternId);
    }
    if (startDate) {
      combined = combined.filter((t) => t.dateClosed >= startDate);
    }
    if (endDate) {
      combined = combined.filter((t) => t.dateClosed <= endDate);
    }

    combined = enrichTradesWithRMultiple(combined);

    return combined.sort((a, b) => new Date(b.dateClosed) - new Date(a.dateClosed));
  },

  /**
   * Creates a new trade with automatic Net P&L and R-multiple calculation (TRD-01, TRD-03)
   */
  async create(data) {
    const netPnL = calculateNetPnL({
      entry: data.entry,
      exit: data.exit,
      quantity: data.quantity,
      direction: data.direction,
      fees: data.fees,
    });

    const rMultiple = calculateRMultiple({
      netPnL,
      entry: data.entry,
      stopLoss: data.stopLoss,
      quantity: data.quantity,
    });

    const result = await db.insert(trades).values({
      patternId: data.patternId,
      symbol: data.symbol.toUpperCase(),
      direction: data.direction.toUpperCase(),
      dateClosed: data.dateClosed,
      entry: String(data.entry),
      exit: String(data.exit),
      quantity: String(data.quantity),
      fees: String(data.fees || 0),
      stopLoss: data.stopLoss ? String(data.stopLoss) : null,
      target: data.target ? String(data.target) : null,
      timeframe: data.timeframe || '5m',
      netPnL: String(netPnL),
      rMultiple: rMultiple ? String(rMultiple) : null,
      notes: data.notes,
    }).returning();

    return result[0];
  },

  /**
   * Updates an existing trade and recalculates metrics (TRD-02)
   */
  async update(id, data) {
    const netPnL = calculateNetPnL({
      entry: data.entry,
      exit: data.exit,
      quantity: data.quantity,
      direction: data.direction,
      fees: data.fees,
    });

    const rMultiple = calculateRMultiple({
      netPnL,
      entry: data.entry,
      stopLoss: data.stopLoss,
      quantity: data.quantity,
    });

    const result = await db.update(trades).set({
      patternId: data.patternId,
      symbol: data.symbol.toUpperCase(),
      direction: data.direction.toUpperCase(),
      dateClosed: data.dateClosed,
      entry: String(data.entry),
      exit: String(data.exit),
      quantity: String(data.quantity),
      fees: String(data.fees || 0),
      stopLoss: data.stopLoss ? String(data.stopLoss) : null,
      target: data.target ? String(data.target) : null,
      timeframe: data.timeframe || '5m',
      netPnL: String(netPnL),
      rMultiple: rMultiple ? String(rMultiple) : null,
      notes: data.notes,
      updatedAt: new Date(),
    }).where(eq(trades.id, id)).returning();

    return result[0];
  },

  /**
   * Deletes a trade by ID (TRD-02)
   */
  async delete(id) {
    await db.delete(trades).where(eq(trades.id, id));
    return { success: true };
  },
};

