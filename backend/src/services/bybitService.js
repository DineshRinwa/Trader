import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import { loadBybitConfig, getBybitBaseUrl, isBybitConnected } from '../config/bybit.js';
import { getDriveClient, loadTokens } from '../config/googleDrive.js';
import { ENV } from '../config/env.js';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { trades } from '../db/schema/trades.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ARCHIVE_FILE = path.resolve(__dirname, '../../.trades_archive.json');
let archiveCache = null;
let archiveLoadedFromDb = false;
const liveProtectionCache = new Map();

const RECV_WINDOW = '5000';

// Bybit V5 strict rule: time range between startTime and endTime cannot exceed 7 days (Error 10001).
// We set MAX_CHUNK_MS to 6 days and 23 hours to safely stay under the 7-day limit.
const MAX_CHUNK_MS = 6 * 24 * 60 * 60 * 1000 + 23 * 60 * 60 * 1000;

/**
 * Splits a broad time range into compliant <= 7-day windows (in epoch ms).
 * Iterates backwards from endTime so most recent trades are retrieved first.
 */
function create7DayWindows(startTime, endTime) {
  const windows = [];
  let curEnd = Number(endTime);
  const start = Number(startTime);

  while (curEnd > start) {
    const curStart = Math.max(start, curEnd - MAX_CHUNK_MS);
    windows.push({ startTime: curStart, endTime: curEnd });
    curEnd = curStart - 1;
  }
  return windows;
}

/**
 * Generates Bybit V5 HMAC-SHA256 signature
 * Rule: HMAC-SHA256(timestamp + apiKey + recvWindow + (queryString or body), apiSecret)
 */
function generateSignature({ apiKey, apiSecret, timestamp, recvWindow, queryOrBody = '' }) {
  const payload = `${timestamp}${apiKey}${recvWindow}${queryOrBody}`;
  return crypto.createHmac('sha256', apiSecret).update(payload).digest('hex');
}

/**
 * Free Bybit V5 API Service for Demo & Live Trade Synchronization
 */
export const bybitService = {
  /**
   * Executes a signed request against Bybit V5 API
   */
  async request({ endpoint, method = 'GET', params = {}, configOverride = null }) {
    const config = configOverride || loadBybitConfig();
    if (!config.apiKey || !config.apiSecret) {
      throw new Error('Bybit API key or secret not configured');
    }

    const baseUrl = getBybitBaseUrl(config.environment);
    const timestamp = Date.now().toString();

    let url = `${baseUrl}${endpoint}`;
    let queryOrBody = '';
    const headers = {
      'X-BAPI-API-KEY': config.apiKey,
      'X-BAPI-TIMESTAMP': timestamp,
      'X-BAPI-RECV-WINDOW': RECV_WINDOW,
    };

    if (method.toUpperCase() === 'GET') {
      const searchParams = new URLSearchParams();
      // Sort keys for consistent URL parameter ordering
      Object.keys(params)
        .sort()
        .forEach((key) => {
          if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
            searchParams.append(key, String(params[key]));
          }
        });
      const queryString = searchParams.toString();
      if (queryString) {
        url += `?${queryString}`;
        queryOrBody = queryString;
      }
    } else {
      headers['Content-Type'] = 'application/json';
      queryOrBody = JSON.stringify(params);
    }

    // Generate HMAC signature
    const signature = generateSignature({
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      timestamp,
      recvWindow: RECV_WINDOW,
      queryOrBody,
    });
    headers['X-BAPI-SIGN'] = signature;

    const fetchOptions = {
      method,
      headers,
    };
    if (method.toUpperCase() !== 'GET' && queryOrBody) {
      fetchOptions.body = queryOrBody;
    }

    const response = await fetch(url, fetchOptions);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(`Bybit HTTP error ${response.status}: ${data.retMsg || response.statusText}`);
    }

    if (data.retCode !== 0) {
      const err = new Error(`Bybit API Error (${data.retCode}): ${data.retMsg}`);
      err.retCode = data.retCode;
      throw err;
    }

    return data.result;
  },

  /**
   * Tests Bybit API credentials by querying account wallet balance
   */
  async testConnection({ apiKey, apiSecret, environment = 'demo' }) {
    const config = { apiKey, apiSecret, environment };
    try {
      // First try UNIFIED account type (most modern Bybit demo/live accounts)
      const unifiedRes = await this.request({
        endpoint: '/v5/account/wallet-balance',
        params: { accountType: 'UNIFIED' },
        configOverride: config,
      });

      const balanceData = this.parseWalletBalance(unifiedRes);
      return { success: true, balance: balanceData };
    } catch (err) {
      // If UNIFIED fails, try CONTRACT account type
      try {
        const contractRes = await this.request({
          endpoint: '/v5/account/wallet-balance',
          params: { accountType: 'CONTRACT' },
          configOverride: config,
        });
        const balanceData = this.parseWalletBalance(contractRes);
        return { success: true, balance: balanceData };
      } catch (fallbackErr) {
        throw new Error(err.message || fallbackErr.message);
      }
    }
  },

  /**
   * Parses Bybit wallet balance response into a clean format
   */
  parseWalletBalance(result) {
    const account = result?.list?.[0] || {};
    const totalEquity = parseFloat(account.totalEquity || '0');
    const totalWalletBalance = parseFloat(account.totalWalletBalance || '0');
    const totalAvailableBalance = parseFloat(account.totalAvailableBalance || '0');

    const coins = (account.coin || []).map((c) => ({
      coin: c.coin,
      walletBalance: parseFloat(c.walletBalance || '0'),
      equity: parseFloat(c.equity || '0'),
      usdValue: parseFloat(c.usdValue || '0'),
      availableToWithdraw: parseFloat(c.availableToWithdraw || '0'),
    }));

    const usdtCoin = coins.find((c) => c.coin === 'USDT');
    const usdtBase = usdtCoin?.equity || usdtCoin?.walletBalance || 0;
    const usdtUsdPrice =
      usdtBase > 0 && usdtCoin?.usdValue > 0 ? usdtCoin.usdValue / usdtBase : 1;
    const totalEquityUsdt =
      totalEquity > 0
        ? Number((totalEquity / usdtUsdPrice).toFixed(2))
        : Number(usdtBase.toFixed(2));

    return {
      totalEquity,
      totalEquityUsdt,
      usdtBalance: Number(usdtBase.toFixed(2)),
      totalWalletBalance,
      totalAvailableBalance,
      coins,
      accountType: account.accountType || 'UNIFIED',
    };
  },

  /**
   * Retrieves active account wallet balance
   */
  async getWalletBalance() {
    try {
      const result = await this.request({
        endpoint: '/v5/account/wallet-balance',
        params: { accountType: 'UNIFIED' },
      });
      return this.parseWalletBalance(result);
    } catch {
      const result = await this.request({
        endpoint: '/v5/account/wallet-balance',
        params: { accountType: 'CONTRACT' },
      });
      return this.parseWalletBalance(result);
    }
  },

  /**
   * Retrieves closed positions and P&L (/v5/position/closed-pnl)
   * Automatically splits ranges > 7 days into compliant <= 7-day chunks (immune to Bybit Error 10001)
   */
  async getClosedPnL({ category = 'linear', symbol, startTime, endTime, limit = 50 }) {
    if (startTime && endTime && (Number(endTime) - Number(startTime) > MAX_CHUNK_MS)) {
      const windows = create7DayWindows(startTime, endTime);
      const allTrades = [];
      const seenIds = new Set();

      for (const win of windows) {
        try {
          const chunkTrades = await this._fetchClosedPnLWindow({
            category,
            symbol,
            startTime: win.startTime,
            endTime: win.endTime,
            limit: 100,
          });

          for (const trade of chunkTrades) {
            if (!seenIds.has(trade.id)) {
              seenIds.add(trade.id);
              allTrades.push(trade);
            }
          }
        } catch (err) {
          console.warn(`[BybitService] Error fetching closed PnL chunk [${win.startTime}-${win.endTime}]:`, err.message);
        }

        // Brief delay between chunks to stay well within Bybit rate limits
        await new Promise((r) => setTimeout(r, 60));
      }

      return allTrades;
    }

    return this._fetchClosedPnLWindow({ category, symbol, startTime, endTime, limit });
  },

  async _fetchClosedPnLWindow({ category = 'linear', symbol, startTime, endTime, limit = 50 }) {
    const allItems = [];
    let cursor = null;
    let pageCount = 0;
    const maxPages = 5;

    do {
      const params = {
        category,
        limit: Math.min(limit, 100),
      };
      if (symbol) params.symbol = symbol;
      if (startTime) params.startTime = startTime;
      if (endTime) params.endTime = endTime;
      if (cursor) params.cursor = cursor;

      const result = await this.request({
        endpoint: '/v5/position/closed-pnl',
        params,
      });

      const list = result.list || [];
      allItems.push(...list);

      cursor = result.nextPageCursor || null;
      pageCount++;
    } while (cursor && pageCount < maxPages);

    return allItems.map((item) => {
      const entryPrice = parseFloat(item.avgEntryPrice || item.orderPrice || '0');
      const exitPrice = parseFloat(item.avgExitPrice || '0');
      const qty = parseFloat(item.closedSize || item.qty || '0');
      const closedPnl = parseFloat(item.closedPnl || '0');
      const leverage = parseFloat(item.leverage || '1');
      const closedTime = parseInt(item.updatedTime || item.createdTime, 10);
      const dateObj = new Date(closedTime);

      const side = item.side?.toLowerCase() === 'buy' ? 'LONG' : 'SHORT';

      // Approximate ROI percentage: closedPnl / (entryValue / leverage) * 100
      const entryValue = entryPrice * qty;
      const margin = leverage > 0 ? entryValue / leverage : entryValue;
      const roi = margin > 0 ? (closedPnl / margin) * 100 : 0;

      return {
        id: item.orderId || `bybit_${item.symbol}_${closedTime}`,
        exchange: 'Bybit',
        symbol: item.symbol,
        category: item.category || category,
        side,
        qty,
        entryPrice,
        exitPrice,
        closedPnl,
        netPnL: closedPnl, // Updated when execution fees are correlated
        roi: Number(roi.toFixed(2)),
        leverage,
        orderType: item.orderType || 'Market',
        closedTime,
        dateClosed: !isNaN(dateObj.getTime())
          ? dateObj.toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        timeClosed: !isNaN(dateObj.getTime())
          ? dateObj.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
          : '12:00:00 PM',
        rawBybit: item,
      };
    });
  },

  /**
   * Retrieves trade execution fills (/v5/execution/list) to get exact fee breakdowns
   * Automatically splits ranges > 7 days into compliant <= 7-day chunks (immune to Bybit Error 10001)
   */
  async getExecutions({ category = 'linear', symbol, startTime, endTime, limit = 100 }) {
    if (startTime && endTime && (Number(endTime) - Number(startTime) > MAX_CHUNK_MS)) {
      const windows = create7DayWindows(startTime, endTime);
      const allExecutions = [];
      const seenExecIds = new Set();

      for (const win of windows) {
        try {
          const chunkExecs = await this._fetchExecutionsWindow({
            category,
            symbol,
            startTime: win.startTime,
            endTime: win.endTime,
            limit: 100,
          });

          for (const exec of chunkExecs) {
            const key = exec.execId || `${exec.orderId}_${exec.execTime}`;
            if (!seenExecIds.has(key)) {
              seenExecIds.add(key);
              allExecutions.push(exec);
            }
          }
        } catch (err) {
          console.warn(`[BybitService] Executions chunk error [${win.startTime}-${win.endTime}]:`, err.message);
        }

        // Brief delay between chunks
        await new Promise((r) => setTimeout(r, 60));
      }

      return allExecutions;
    }

    return this._fetchExecutionsWindow({ category, symbol, startTime, endTime, limit });
  },

  async _fetchExecutionsWindow({ category = 'linear', symbol, startTime, endTime, limit = 100 }) {
    const allExecs = [];
    let cursor = null;
    let pageCount = 0;
    const maxPages = 5;

    do {
      const params = {
        category,
        limit: Math.min(limit, 100),
      };
      if (symbol) params.symbol = symbol;
      if (startTime) params.startTime = startTime;
      if (endTime) params.endTime = endTime;
      if (cursor) params.cursor = cursor;

      const result = await this.request({
        endpoint: '/v5/execution/list',
        params,
      });

      const list = result.list || [];
      allExecs.push(...list);

      cursor = result.nextPageCursor || null;
      pageCount++;
    } while (cursor && pageCount < maxPages);

    return allExecs.map((e) => ({
      execId: e.execId,
      orderId: e.orderId,
      symbol: e.symbol,
      side: e.side,
      execPrice: parseFloat(e.execPrice || '0'),
      execQty: parseFloat(e.execQty || '0'),
      execFee: parseFloat(e.execFee || '0'),
      feeCurrency: e.feeCurrency || 'USDT',
      execTime: parseInt(e.execTime, 10),
      closedSize: parseFloat(e.closedSize || '0'),
      isMaker: e.isMaker,
    }));
  },

  /**
   * Fetches and normalizes all closed Bybit trades for a specific calendar date (YYYY-MM-DD).
   * Correlates closed positions with executions to deduct exchange fees.
   */
  async getTradesForDate(dateString, category = 'linear') {
    await this.ensureArchiveLoaded();
    // Construct local midnight to end-of-day timestamps in epoch ms
    const [year, month, day] = dateString.split('-').map(Number);
    const startOfDay = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
    const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999).getTime();

    // 1. Check permanent archive for trades matching this date
    const archived = this.loadArchive();
    const archivedOnDate = archived.filter((t) => {
      const closedTime = t.closedTime || (t.dateClosed ? new Date(t.dateClosed).getTime() : 0);
      return closedTime >= startOfDay && closedTime <= endOfDay;
    });

    let liveTrades = [];
    try {
      // 2. Fetch closed positions for the date from Bybit API (if connected)
      if (isBybitConnected()) {
        const closedPositions = await this.getClosedPnL({
          category,
          startTime: startOfDay,
          endTime: endOfDay,
          limit: 100,
        });

        if (closedPositions.length > 0) {
          // Fetch trade executions for fee deduction
          let executions = [];
          try {
            executions = await this.getExecutions({
              category,
              startTime: startOfDay,
              endTime: endOfDay,
              limit: 100,
            });
          } catch (e) {
            console.warn('[BybitService] Executions fetch warning:', e.message);
          }

          liveTrades = closedPositions.map((pos) => {
            const matchingExecs = executions.filter(
              (exec) =>
                exec.orderId === pos.id ||
                (exec.symbol === pos.symbol && Math.abs(exec.execTime - pos.closedTime) < 10000)
            );

            const totalFees = matchingExecs.reduce((sum, e) => sum + Math.abs(e.execFee), 0);
            // Bybit's closedPnl already includes opening, closing, and funding fees
            const netPnL = Number(pos.closedPnl.toFixed(2));
            const cachedProt = liveProtectionCache.get(`${pos.symbol}_${pos.side}`);

            return {
              ...pos,
              stopLoss: pos.stopLoss ?? cachedProt?.stopLoss ?? null,
              target: pos.target ?? pos.takeProfit ?? cachedProt?.takeProfit ?? null,
              fee: Number(totalFees.toFixed(4)),
              netPnL,
              isWin: netPnL > 0,
              isLoss: netPnL < 0,
              isBreakeven: netPnL === 0,
            };
          });

          // Auto-archive fetched live trades so they are never lost even after 6 months
          this.archiveTrades(liveTrades);
        }
      }
    } catch (err) {
      console.warn('[BybitService] API fetch for date encountered error or offline:', err.message);
    }

    // Merge live trades with archived trades (deduplicated by key)
    const combinedMap = new Map();
    archivedOnDate.forEach((t) => {
      const key = t.id || `${t.symbol}_${t.closedTime || t.dateClosed}`;
      combinedMap.set(key, t);
    });
    liveTrades.forEach((t) => {
      const key = t.id || `${t.symbol}_${t.closedTime || t.dateClosed}`;
      combinedMap.set(key, t);
    });

    return Array.from(combinedMap.values());
  },

  /**
   * Ensures archived Bybit trades are loaded from the PostgreSQL trades table (with local JSON fallback/seed).
   */
  async ensureArchiveLoaded() {
    if (archiveLoadedFromDb && archiveCache !== null) return archiveCache;
    try {
      // Remove any previously mis-parsed UNKNOWN CSV import rows
      await db
        .delete(trades)
        .where(and(eq(trades.symbol, 'UNKNOWN'), eq(trades.source, 'bybit_csv_import')));

      const rows = await db
        .select()
        .from(trades)
        .where(isNotNull(trades.externalId));

      if (rows.length > 0) {
        archiveCache = rows.map((r) => ({
          ...(r.metadata && typeof r.metadata === 'object' ? r.metadata : {}),
          id: r.externalId,
          patternId: r.patternId || r.metadata?.patternId || null,
          symbol: r.symbol,
          side: r.direction,
          dateClosed: r.dateClosed,
          entryPrice: Number(r.entry),
          exitPrice: Number(r.exit),
          qty: Number(r.quantity),
          fee: Number(r.fees),
          stopLoss: r.stopLoss != null ? Number(r.stopLoss) : r.metadata?.stopLoss ?? null,
          target: r.target != null ? Number(r.target) : r.metadata?.target ?? null,
          netPnL: Number(r.netPnL),
          source: r.source || 'bybit_archive',
        }));
        archiveLoadedFromDb = true;
        try {
          fs.writeFileSync(ARCHIVE_FILE, JSON.stringify(archiveCache, null, 2), 'utf8');
        } catch { }
        return archiveCache;
      }

      // First run against an empty DB: seed trades table from local .trades_archive.json if present
      const diskTrades = this.readArchiveFromDisk().filter(
        (t) => !(t.symbol === 'UNKNOWN' && t.source === 'bybit_csv_import')
      );
      if (diskTrades.length > 0) {
        archiveCache = diskTrades;
        archiveLoadedFromDb = true;
        await this.upsertArchiveToDb(diskTrades);
        return archiveCache;
      }

      archiveCache = [];
      archiveLoadedFromDb = true;
      return archiveCache;
    } catch (err) {
      console.warn('[BybitService] Failed to load archive from trades table, using disk fallback:', err.message);
      return this.readArchiveFromDisk();
    }
  },

  async upsertArchiveToDb(items = []) {
    if (!Array.isArray(items) || items.length === 0) return;
    const chunkSize = 100;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize).map((t) => {
        const externalId = String(t.id || `${t.symbol}_${t.closedTime || t.dateClosed}`);
        const entryNum = Number(t.entryPrice ?? t.entry ?? 0) || 0;
        const exitNum = Number(t.exitPrice ?? t.exit ?? 0) || 0;
        const qtyNum = Number(t.qty ?? t.quantity ?? 0) || 0;
        const feeNum = Number(t.fee ?? t.fees ?? 0) || 0;
        const pnlNum = Number(t.netPnL ?? 0) || 0;
        return {
          externalId,
          patternId: t.patternId || null,
          source: String(t.source || 'bybit_archive'),
          symbol: String(t.symbol || 'UNKNOWN').toUpperCase(),
          direction: String(t.side || t.direction || 'LONG').toUpperCase(),
          dateClosed: String(t.dateClosed || new Date().toISOString().slice(0, 10)),
          entry: entryNum.toFixed(4),
          exit: exitNum.toFixed(4),
          quantity: qtyNum.toFixed(4),
          fees: feeNum.toFixed(2),
          stopLoss: t.stopLoss != null ? Number(t.stopLoss).toFixed(4) : null,
          target: t.target != null ? Number(t.target).toFixed(4) : null,
          netPnL: pnlNum.toFixed(2),
          rMultiple: t.rMultiple != null ? Number(t.rMultiple).toFixed(2) : null,
          notes: t.notes || null,
          metadata: t,
          updatedAt: new Date(),
        };
      });
      await db
        .insert(trades)
        .values(chunk)
        .onConflictDoUpdate({
          target: trades.externalId,
          set: {
            entry: sql`excluded.entry`,
            exit: sql`excluded.exit`,
            quantity: sql`excluded.quantity`,
            fees: sql`excluded.fees`,
            stopLoss: sql`COALESCE(excluded.stop_loss, trades.stop_loss)`,
            target: sql`COALESCE(excluded.target, trades.target)`,
            netPnL: sql`excluded.net_pnl`,
            metadata: sql`excluded.metadata`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    }
  },

  readArchiveFromDisk() {
    try {
      if (fs.existsSync(ARCHIVE_FILE)) {
        const raw = fs.readFileSync(ARCHIVE_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch (err) {
      console.warn('[BybitService] Failed to read trade archive:', err.message);
    }
    return [];
  },

  /**
   * Loads all permanently archived trades (from DB cache or local disk)
   */
  loadArchive() {
    if (archiveCache !== null) return archiveCache;
    return this.readArchiveFromDisk();
  },

  /**
   * Saves trades into permanent archival storage with deduplication (trades table + local disk cache)
   */
  archiveTrades(tradesList = []) {
    const existing = this.loadArchive();
    const tradeMap = new Map();

    // Index existing trades
    existing.forEach((t) => {
      const key = t.id || `${t.symbol}_${t.closedTime || t.dateClosed}`;
      tradeMap.set(key, t);
    });

    let newCount = 0;
    let updatedExisting = false;
    const changedItems = [];
    const nowIso = new Date().toISOString();

    // Deduplicate and append new trades (backfill openTime if missing on existing)
    tradesList.forEach((t) => {
      const key = t.id || `${t.symbol}_${t.closedTime || t.dateClosed}`;
      if (!tradeMap.has(key)) {
        const item = {
          ...t,
          archivedAt: nowIso,
          isPermanent: true,
        };
        tradeMap.set(key, item);
        changedItems.push(item);
        newCount++;
      } else {
        const prev = tradeMap.get(key);
        const updates = {};
        if (!prev.openTime && t.openTime && t.openTime < (prev.closedTime || t.closedTime)) {
          updates.openTime = t.openTime;
        }
        if (!prev.tradeMode && t.tradeMode) {
          updates.tradeMode = t.tradeMode;
        }
        if (prev.stopLoss == null && t.stopLoss != null) {
          updates.stopLoss = t.stopLoss;
        }
        if (prev.target == null && t.target != null) {
          updates.target = t.target;
        }
        if (Object.keys(updates).length > 0) {
          const merged = { ...prev, ...updates };
          tradeMap.set(key, merged);
          changedItems.push(merged);
          updatedExisting = true;
        }
      }
    });

    const updatedList = Array.from(tradeMap.values());
    if (newCount > 0 || updatedExisting) {
      archiveCache = updatedList;
      try {
        fs.writeFileSync(ARCHIVE_FILE, JSON.stringify(updatedList, null, 2), 'utf8');
      } catch { }
      this.upsertArchiveToDb(changedItems).catch((err) => {
        console.warn('[BybitService] Failed to persist archive to trades table:', err.message);
      });
    }

    return {
      newCount,
      totalArchived: updatedList.length,
      trades: updatedList,
    };
  },

  /**
   * Automatically fetches recent Bybit trades across a lookback window and archives them permanently
   */
  async autoSyncAndArchive({ lookbackDays = 60, category = 'linear' } = {}) {
    await this.ensureArchiveLoaded();
    const safeDays = Math.min(Math.max(Number(lookbackDays) || 60, 1), 180);
    const startTime = Date.now() - safeDays * 24 * 60 * 60 * 1000;
    const endTime = Date.now();

    // 1. Fetch closed positions within the lookback window
    const positions = await this.getClosedPnL({
      category,
      startTime,
      endTime,
      limit: 100,
    });

    if (positions.length === 0) {
      const existing = this.loadArchive();
      return {
        fetchedCount: 0,
        newArchivedCount: 0,
        totalArchived: existing.length,
        lookbackDays,
      };
    }

    // Check if any fetched position is new or missing real openTime before fetching executions
    const existing = this.loadArchive();
    const existingMap = new Map(
      existing.map((t) => [t.id || `${t.symbol}_${t.closedTime || t.dateClosed}`, t])
    );
    const hasNewOrNeedsBackfill = positions.some((pos) => {
      const key = pos.id || `${pos.symbol}_${pos.closedTime || pos.dateClosed}`;
      const prev = existingMap.get(key);
      return !prev || !prev.openTime || !prev.tradeMode;
    });

    if (!hasNewOrNeedsBackfill) {
      return {
        fetchedCount: positions.length,
        newArchivedCount: 0,
        totalArchived: existing.length,
        lookbackDays,
      };
    }

    // 2. Fetch executions for accurate commission fees & account marginMode (only when new trades exist or backfill needed)
    let executions = [];
    let accountMarginMode = '';
    try {
      const [execs, accountInfo] = await Promise.all([
        this.getExecutions({
          category,
          startTime,
          endTime,
          limit: 100,
        }),
        this.request({ endpoint: '/v5/account/info', params: {} }).catch(() => null),
      ]);
      executions = execs;
      accountMarginMode = String(accountInfo?.marginMode || '').toUpperCase();
    } catch (e) {
      console.warn('[BybitService] Executions fetch error:', e.message);
    }

    const resolvedTradeMode =
      accountMarginMode === 'ISOLATED_MARGIN'
        ? 'Isolated'
        : accountMarginMode === 'PORTFOLIO_MARGIN'
          ? 'Portfolio'
          : 'Cross';

    // 3. Correlate fees & real opening execution time
    const normalized = positions.map((pos) => {
      const matchingExecs = executions.filter(
        (exec) =>
          exec.orderId === pos.id ||
          (exec.symbol === pos.symbol && Math.abs(exec.execTime - pos.closedTime) < 10000)
      );
      const entrySide = pos.side === 'LONG' ? 'Buy' : 'Sell';
      const openingFill = executions
        .filter(
          (exec) =>
            exec.symbol === pos.symbol &&
            exec.side === entrySide &&
            exec.closedSize === 0 &&
            exec.execTime <= pos.closedTime
        )
        .sort((a, b) => b.execTime - a.execTime)[0];

      const totalFees = matchingExecs.reduce((sum, e) => sum + Math.abs(e.execFee), 0);
      // Bybit's closedPnl already includes opening, closing, and funding fees
      const netPnL = Number(pos.closedPnl.toFixed(2));
      const cachedProt = liveProtectionCache.get(`${pos.symbol}_${pos.side}`);
      return {
        ...pos,
        tradeMode: pos.tradeMode || resolvedTradeMode,
        openTime: openingFill ? openingFill.execTime : pos.openTime || null,
        stopLoss: pos.stopLoss ?? cachedProt?.stopLoss ?? null,
        target: pos.target ?? pos.takeProfit ?? cachedProt?.takeProfit ?? null,
        fee: Number(totalFees.toFixed(4)),
        netPnL,
        isWin: netPnL > 0,
        isLoss: netPnL < 0,
        isBreakeven: netPnL === 0,
      };
    });

    // 4. Archive into permanent storage
    const archiveResult = this.archiveTrades(normalized);

    return {
      fetchedCount: normalized.length,
      newArchivedCount: archiveResult.newCount,
      totalArchived: archiveResult.totalArchived,
      lookbackDays,
    };
  },

  /**
   * Imports historical Bybit CSV export (for trades older than 6 months exported from Bybit website)
   */
  async importBybitCsv(csvContent) {
    if (!csvContent || typeof csvContent !== 'string') {
      throw new Error('CSV content is required');
    }

    const cleaned = csvContent.replace(/^\uFEFF/, '');
    const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV must contain a header and at least one data row');
    }

    const parseCsvRow = (line) => {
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
    };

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

    const parseCsvNum = (val) => {
      if (!val) return 0;
      const num = parseFloat(String(val).replace(/,/g, '').replace(/\s*USDT$/i, '').trim());
      return Number.isFinite(num) ? num : 0;
    };

    const parseSide = (raw) => {
      const s = String(raw || '').toLowerCase();
      if (s.includes('short')) return 'SHORT';
      if (s.includes('long')) return 'LONG';
      return s.includes('buy') ? 'LONG' : 'SHORT';
    };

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
      const dateClosed = !isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0];
      const timeClosed = !isNaN(parsedDate.getTime()) ? parsedDate.toLocaleTimeString() : '12:00:00 PM';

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

    await this.ensureArchiveLoaded();
    const existingArchive = this.loadArchive();
    const existingIds = new Set(existingArchive.map((t) => String(t.id)));

    // Pool of existing trades for occurrence-counted fallback matching (handles missing Order ID & identical same-day scalps)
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

    const archiveRes = this.archiveTrades(uniqueTradesToArchive);
    return {
      importedCount: archiveRes.newCount,
      duplicatesSkipped: parsedTrades.length - archiveRes.newCount,
      totalArchived: archiveRes.totalArchived,
      totalParsedRows: parsedTrades.length,
    };
  },

  /**
   * Generates a clean CSV string of all permanently archived trades
   */
  exportArchiveToCsv() {
    const trades = this.loadArchive();
    const headers = [
      'Trade ID',
      'Symbol',
      'Direction',
      'Quantity',
      'Entry Price',
      'Exit Price',
      'Closed PnL',
      'Net PnL',
      'Fees',
      'Date Closed',
      'Time Closed',
      'Source',
      'Archived At',
    ];

    const rows = trades.map((t) => [
      t.id,
      t.symbol,
      t.side,
      t.qty,
      t.entryPrice,
      t.exitPrice,
      t.closedPnl,
      t.netPnL,
      t.fee,
      t.dateClosed,
      t.timeClosed,
      t.source || 'bybit_api',
      t.archivedAt,
    ]);

    const csvLines = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c ?? ''}"`).join(','))];
    return csvLines.join('\n');
  },

  /**
   * Exports an immutable backup of all lifetime trades to Google Drive ($0 Cost)
   */
  async exportToGoogleDrive({ tokens, folderId } = {}) {
    const drive = getDriveClient(tokens);
    const targetFolderId = folderId || ENV.GOOGLE.FOLDER_ID;

    // 1. Locate or create "Backups" subfolder
    let backupsFolderId = null;
    const searchRes = await drive.files.list({
      q: targetFolderId
        ? `'${targetFolderId}' in parents and name = 'Backups' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
        : `name = 'Backups' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      fields: 'files(id, name)',
      spaces: 'drive',
    });

    if (searchRes.data.files?.length > 0) {
      backupsFolderId = searchRes.data.files[0].id;
    } else {
      const createRes = await drive.files.create({
        requestBody: {
          name: 'Backups',
          mimeType: 'application/vnd.google-apps.folder',
          parents: targetFolderId ? [targetFolderId] : [],
        },
        fields: 'id, name',
      });
      backupsFolderId = createRes.data.id;
    }

    // 2. Generate CSV content
    await this.ensureArchiveLoaded();
    const csvContent = this.exportArchiveToCsv();
    const trades = this.loadArchive();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `Trading_Journal_Backup_${dateStamp}.csv`;

    const stream = new Readable();
    stream.push(csvContent);
    stream.push(null);

    // 3. Upload backup file into Backups folder
    const fileRes = await drive.files.create({
      requestBody: {
        name: fileName,
        parents: [backupsFolderId],
      },
      media: {
        mimeType: 'text/csv',
        body: stream,
      },
      fields: 'id, name, webViewLink, createdTime',
    });

    return {
      success: true,
      fileId: fileRes.data.id,
      fileName: fileRes.data.name,
      folderName: 'Backups',
      webViewLink: fileRes.data.webViewLink,
      totalTradesArchived: trades.length,
      createdAt: fileRes.data.createdTime,
    };
  },

  /**
   * Retrieves active live positions from Bybit (/v5/position/list)
   * Also checks /v5/account/info marginMode because UTA accounts return tradeMode=0 even in Isolated mode.
   */
  async getLivePositions({ category = 'linear', settleCoin = 'USDT' } = {}) {
    const settleCoins =
      category === 'linear' && (!settleCoin || settleCoin === 'ALL')
        ? ['USDT', 'USDC']
        : [settleCoin || 'USDT'];

    const fetchPositionsForCoin = async (coin) => {
      const items = [];
      let cursor = '';
      for (let page = 0; page < 5; page++) {
        const params = { category, settleCoin: coin, limit: 100 };
        if (cursor) params.cursor = cursor;
        const res = await this.request({ endpoint: '/v5/position/list', params });
        items.push(...(res?.list || []));
        cursor = res?.nextPageCursor || '';
        if (!cursor) break;
      }
      return items;
    };

    const [coinResults, accountInfo] = await Promise.all([
      Promise.all(
        settleCoins.map((coin) =>
          fetchPositionsForCoin(coin).catch((err) => {
            if (coin === settleCoins[0]) throw err;
            return [];
          })
        )
      ),
      this.request({
        endpoint: '/v5/account/info',
        params: {},
      }).catch(() => null),
    ]);

    const rawList = coinResults.flat();
    const accountMarginMode = String(accountInfo?.marginMode || '').toUpperCase();
    const activeRawPositions = rawList.filter((p) => parseFloat(p.size || '0') > 0);

    // Fetch recent executions per active symbol to get the true opening fill time
    // (Bybit /v5/position/list createdTime reflects when the symbol slot was first ever created, not the current trade)
    const openTimeByPosition = new Map();
    await Promise.all(
      activeRawPositions.map(async (p) => {
        try {
          const execRes = await this.request({
            endpoint: '/v5/execution/list',
            params: { category, symbol: p.symbol, limit: 100 },
          });
          const fills = (execRes?.list || [])
            .filter((e) => !e.execType || e.execType === 'Trade')
            .map((e) => ({
              side: e.side,
              closedSize: parseFloat(e.closedSize || '0'),
              execTime: parseInt(e.execTime || '0', 10),
            }))
            .sort((a, b) => b.execTime - a.execTime);

          const entrySide = p.side?.toLowerCase() === 'buy' ? 'Buy' : 'Sell';
          let currentOpenTime = null;
          for (const fill of fills) {
            if (fill.closedSize > 0) {
              // Reached a previous position close — stop walking back
              if (currentOpenTime) break;
              continue;
            }
            if (fill.side === entrySide) {
              currentOpenTime = fill.execTime;
            }
          }
          if (currentOpenTime) {
            openTimeByPosition.set(`${p.symbol}_${p.positionIdx || 0}`, currentOpenTime);
          }
        } catch {
          // Non-fatal fallback to position createdTime/updatedTime
        }
      })
    );

    return activeRawPositions.map((p) => {
      const posKey = `${p.symbol}_${p.positionIdx || 0}`;
      const isIsolated =
        Number(p.tradeMode) === 1 ||
        p.isIsolated === true ||
        accountMarginMode === 'ISOLATED_MARGIN';
      const tradeMode = isIsolated
        ? 'Isolated'
        : accountMarginMode === 'PORTFOLIO_MARGIN'
          ? 'Portfolio'
          : 'Cross';

      return {
        id: posKey,
        symbol: p.symbol,
        side: p.side?.toLowerCase() === 'buy' ? 'LONG' : 'SHORT',
        size: parseFloat(p.size || '0'),
        entryPrice: parseFloat(p.avgPrice || '0'),
        markPrice: parseFloat(p.markPrice || '0'),
        unrealisedPnl: parseFloat(p.unrealisedPnl || '0'),
        leverage: parseFloat(p.leverage || '1'),
        positionValue: parseFloat(p.positionValue || '0'),
        positionIM:
          parseFloat(p.positionIM || '0') ||
          (parseFloat(p.leverage || '1') > 0
            ? parseFloat(p.positionValue || '0') / parseFloat(p.leverage || '1')
            : 0),
        tradeMode,
        curRealisedPnl: parseFloat(p.curRealisedPnl || '0'),
        takeProfit: parseFloat(p.takeProfit || '0') || null,
        stopLoss: parseFloat(p.stopLoss || '0') || null,
        liqPrice: parseFloat(p.liqPrice || '0') || null,
        createdTime:
          openTimeByPosition.get(posKey) ||
          parseInt(p.createdTime || p.updatedTime || Date.now(), 10),
        updatedTime: parseInt(p.updatedTime || Date.now(), 10),
      };
    });
  },

  /**
   * Retrieves active / open limit & conditional orders from Bybit (/v5/order/realtime)
   */
  async getOpenOrders({ category = 'linear', settleCoin = 'USDT' } = {}) {
    const settleCoins =
      category === 'linear' && (!settleCoin || settleCoin === 'ALL')
        ? ['USDT', 'USDC']
        : [settleCoin || 'USDT'];

    const fetchOrdersForCoin = async (coin) => {
      const items = [];
      let cursor = '';
      for (let page = 0; page < 5; page++) {
        const params = { category, settleCoin: coin, openOnly: 0, limit: 50 };
        if (cursor) params.cursor = cursor;
        const res = await this.request({ endpoint: '/v5/order/realtime', params });
        items.push(...(res?.list || []));
        cursor = res?.nextPageCursor || '';
        if (!cursor) break;
      }
      return items;
    };

    const coinResults = await Promise.all(
      settleCoins.map((coin) =>
        fetchOrdersForCoin(coin).catch((err) => {
          if (coin === settleCoins[0]) throw err;
          return [];
        })
      )
    );

    const list = coinResults.flat();
    return list.map((o) => {
      const isBuy = o.side?.toLowerCase() === 'buy';
      const isReduceOnly = Boolean(o.reduceOnly);
      return {
        orderId: o.orderId,
        symbol: o.symbol,
        // Reduce-only Buy closes a Short; reduce-only Sell closes a Long
        side: isReduceOnly ? (isBuy ? 'SHORT' : 'LONG') : isBuy ? 'LONG' : 'SHORT',
        rawSide: o.side || '',
        orderType: o.orderType || 'Limit',
        price: parseFloat(o.price || '0'),
        qty: parseFloat(o.qty || '0'),
        leavesQty: parseFloat(o.leavesQty || o.qty || '0'),
        triggerPrice: parseFloat(o.triggerPrice || '0') || null,
        takeProfit: parseFloat(o.takeProfit || '0') || null,
        stopLoss: parseFloat(o.stopLoss || '0') || null,
        orderStatus: o.orderStatus || 'New',
        reduceOnly: isReduceOnly,
        closeOnTrigger: Boolean(o.closeOnTrigger),
        stopOrderType: o.stopOrderType || '',
        createdTime: parseInt(o.createdTime || Date.now(), 10),
      };
    });
  },

  /**
   * Retrieves both live open positions and open limit orders in parallel
   */
  async getLivePositionsAndOrders({ category = 'linear', settleCoin = 'USDT' } = {}) {
    const [positions, openOrders] = await Promise.all([
      this.getLivePositions({ category, settleCoin }),
      this.getOpenOrders({ category, settleCoin }),
    ]);

    for (const pos of positions) {
      const key = `${pos.symbol}_${pos.side}`;
      const tpOrder = openOrders.find(
        (o) =>
          o.symbol === pos.symbol &&
          o.side === pos.side &&
          (o.stopOrderType === 'TakeProfit' || o.stopOrderType === 'PartialTakeProfit') &&
          o.triggerPrice
      );
      const slOrder = openOrders.find(
        (o) =>
          o.symbol === pos.symbol &&
          o.side === pos.side &&
          (o.stopOrderType === 'StopLoss' || o.stopOrderType === 'PartialStopLoss' || o.stopOrderType === 'TrailingStop') &&
          o.triggerPrice
      );
      const resolvedTp = pos.takeProfit ?? tpOrder?.triggerPrice ?? null;
      const resolvedSl = pos.stopLoss ?? slOrder?.triggerPrice ?? null;
      if (resolvedTp || resolvedSl) {
        liveProtectionCache.set(key, {
          stopLoss: resolvedSl,
          takeProfit: resolvedTp,
          updatedAt: Date.now(),
        });
      }
    }

    return { positions, openOrders };
  },
};
