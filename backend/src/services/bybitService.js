import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import { loadBybitConfig, getBybitBaseUrl, isBybitConnected } from '../config/bybit.js';
import { getDriveClient, loadTokens } from '../config/googleDrive.js';
import { appSettingsService } from './appSettingsService.js';
import { parseBybitCsvText, deduplicateParsedCsvTrades } from '../utils/bybitCsvParser.js';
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
let protectionCacheLoaded = false;

async function ensureProtectionCacheLoaded() {
  if (protectionCacheLoaded) return;
  protectionCacheLoaded = true;
  const saved = await appSettingsService.get('live_protection_cache');
  if (saved && typeof saved === 'object') {
    for (const [key, val] of Object.entries(saved)) {
      if (val && (val.stopLoss || val.takeProfit)) {
        liveProtectionCache.set(key, val);
      }
    }
  }
}

function persistProtectionCache() {
  const entries = Array.from(liveProtectionCache.entries()).slice(-50);
  appSettingsService.set('live_protection_cache', Object.fromEntries(entries)).catch(() => {});
}

const liveOpenTimeCache = new Map();
let openTimeCacheLoaded = false;

async function ensureOpenTimeCacheLoaded() {
  if (openTimeCacheLoaded) return;
  openTimeCacheLoaded = true;
  try {
    const saved = await appSettingsService.get('live_open_time_cache');
    if (saved && typeof saved === 'object') {
      for (const [key, val] of Object.entries(saved)) {
        if (val && val.openTime && val.side) {
          liveOpenTimeCache.set(key, val);
        }
      }
    }
  } catch {
    // Non-fatal: start with empty in-memory cache
  }
}

function persistOpenTimeCache() {
  const entries = Array.from(liveOpenTimeCache.entries()).slice(-50);
  appSettingsService.set('live_open_time_cache', Object.fromEntries(entries)).catch(() => {});
}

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

const TIME_SYNC_TTL_MS = 5 * 60 * 1000;
const timeOffsetByBaseUrl = new Map();
const timeSyncInFlight = new Map();

async function syncServerTimeOffset(baseUrl, force = false) {
  const cached = timeOffsetByBaseUrl.get(baseUrl);
  if (!force && cached && Date.now() - cached.syncedAt < TIME_SYNC_TTL_MS) {
    return cached.offsetMs;
  }

  if (timeSyncInFlight.has(baseUrl)) {
    return timeSyncInFlight.get(baseUrl);
  }

  const syncPromise = (async () => {
    try {
      const res = await fetch(`${baseUrl}/v5/market/time`);
      const data = await res.json().catch(() => ({}));
      const timeNano = data?.result?.timeNano;
      const serverMs = timeNano
        ? Number(BigInt(timeNano) / 1000000n)
        : Number(data?.time || (data?.result?.timeSecond ? Number(data.result.timeSecond) * 1000 : 0));

      if (Number.isFinite(serverMs) && serverMs > 0) {
        const offsetMs = serverMs - Date.now();
        timeOffsetByBaseUrl.set(baseUrl, { offsetMs, syncedAt: Date.now() });
        return offsetMs;
      }
    } catch {
      // Non-fatal: fall back to last known offset or 0
    } finally {
      timeSyncInFlight.delete(baseUrl);
    }
    return cached?.offsetMs ?? 0;
  })();

  timeSyncInFlight.set(baseUrl, syncPromise);
  return syncPromise;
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
  async request({ endpoint, method = 'GET', params = {}, configOverride = null, _retriedTimeSync = false }) {
    const config = configOverride || loadBybitConfig();
    if (!config.apiKey || !config.apiSecret) {
      throw new Error('Bybit API key or secret not configured');
    }

    const baseUrl = getBybitBaseUrl(config.environment);
    const offsetMs = await syncServerTimeOffset(baseUrl, false);
    const timestamp = String(Date.now() + offsetMs);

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
      if (data.retCode === 10002 && !_retriedTimeSync) {
        await syncServerTimeOffset(baseUrl, true);
        return this.request({
          endpoint,
          method,
          params,
          configOverride,
          _retriedTimeSync: true,
        });
      }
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
    const maxPages = 20;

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

      // In Bybit /v5/position/closed-pnl, item.side is the CLOSING order side:
      // 'Sell' closes a LONG position; 'Buy' closes a SHORT position.
      const side = item.side?.toLowerCase() === 'sell' ? 'LONG' : 'SHORT';
      const openFee = Math.abs(parseFloat(item.openFee || '0')) || 0;
      const closeFee = Math.abs(parseFloat(item.closeFee || '0')) || 0;
      const fee = Number((openFee + closeFee).toFixed(4));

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
        netPnL: Number(closedPnl.toFixed(2)),
        roi: Number(roi.toFixed(2)),
        leverage,
        openFee,
        closeFee,
        fee,
        orderType: item.orderType || 'Market',
        repairedSideFeeV1: true,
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
    const maxPages = 20;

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
      execType: e.execType || 'Trade',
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
   * Retrieves historical orders (/v5/order/history) for exact orderType, stopLoss, and takeProfit
   */
  async getOrderHistory({ category = 'linear', symbol, startTime, endTime, limit = 50 }) {
    if (startTime && endTime && Number(endTime) - Number(startTime) > MAX_CHUNK_MS) {
      const windows = create7DayWindows(startTime, endTime);
      const allOrders = [];
      const seenIds = new Set();

      for (const win of windows) {
        try {
          const chunk = await this._fetchOrderHistoryWindow({
            category,
            symbol,
            startTime: win.startTime,
            endTime: win.endTime,
            limit: 50,
          });
          for (const ord of chunk) {
            if (!seenIds.has(ord.orderId)) {
              seenIds.add(ord.orderId);
              allOrders.push(ord);
            }
          }
        } catch (err) {
          console.warn(`[BybitService] Order history chunk error [${win.startTime}-${win.endTime}]:`, err.message);
        }
        await new Promise((r) => setTimeout(r, 60));
      }
      return allOrders;
    }

    return this._fetchOrderHistoryWindow({ category, symbol, startTime, endTime, limit });
  },

  async _fetchOrderHistoryWindow({ category = 'linear', symbol, startTime, endTime, limit = 50 }) {
    const allItems = [];
    let cursor = null;
    let pageCount = 0;
    const maxPages = 20;

    do {
      const params = {
        category,
        limit: Math.min(limit, 50),
      };
      if (symbol) params.symbol = symbol;
      if (startTime) params.startTime = startTime;
      if (endTime) params.endTime = endTime;
      if (cursor) params.cursor = cursor;

      const result = await this.request({
        endpoint: '/v5/order/history',
        params,
      });

      const list = result.list || [];
      allItems.push(...list);

      cursor = result.nextPageCursor || null;
      pageCount++;
    } while (cursor && pageCount < maxPages);

    return allItems.map((o) => ({
      orderId: o.orderId,
      symbol: o.symbol,
      side: o.side,
      orderType: o.orderType || '',
      stopOrderType: o.stopOrderType || '',
      orderStatus: o.orderStatus || '',
      price: parseFloat(o.price || '0') || 0,
      avgPrice: parseFloat(o.avgPrice || '0') || 0,
      triggerPrice: parseFloat(o.triggerPrice || '0') || 0,
      stopLoss: parseFloat(o.stopLoss || '0') || 0,
      takeProfit: parseFloat(o.takeProfit || '0') || 0,
      reduceOnly: Boolean(o.reduceOnly),
      createdTime: parseInt(o.createdTime || '0', 10),
      updatedTime: parseInt(o.updatedTime || '0', 10),
    }));
  },

  /**
   * Retrieves account transaction log (/v5/account/transaction-log) for exact funding & settlement fees
   */
  async getTransactionLog({ accountType = 'UNIFIED', category = 'linear', startTime, endTime, limit = 50 }) {
    if (startTime && endTime && Number(endTime) - Number(startTime) > MAX_CHUNK_MS) {
      const windows = create7DayWindows(startTime, endTime);
      const allLogs = [];
      const seenIds = new Set();

      for (const win of windows) {
        try {
          const chunk = await this._fetchTransactionLogWindow({
            accountType,
            category,
            startTime: win.startTime,
            endTime: win.endTime,
            limit: 50,
          });
          for (const log of chunk) {
            const key = log.id || `${log.symbol}_${log.transactionTime}_${log.type}`;
            if (!seenIds.has(key)) {
              seenIds.add(key);
              allLogs.push(log);
            }
          }
        } catch (err) {
          console.warn(`[BybitService] Transaction log chunk error [${win.startTime}-${win.endTime}]:`, err.message);
        }
        await new Promise((r) => setTimeout(r, 60));
      }
      return allLogs;
    }

    return this._fetchTransactionLogWindow({ accountType, category, startTime, endTime, limit });
  },

  async _fetchTransactionLogWindow({ accountType = 'UNIFIED', category = 'linear', startTime, endTime, limit = 50 }) {
    const allItems = [];
    let cursor = null;
    let pageCount = 0;
    const maxPages = 20;

    do {
      const params = {
        accountType,
        category,
        limit: Math.min(limit, 50),
      };
      if (startTime) params.startTime = startTime;
      if (endTime) params.endTime = endTime;
      if (cursor) params.cursor = cursor;

      const result = await this.request({
        endpoint: '/v5/account/transaction-log',
        params,
      });

      const list = result.list || [];
      allItems.push(...list);

      cursor = result.nextPageCursor || null;
      pageCount++;
    } while (cursor && pageCount < maxPages);

    return allItems.map((l) => ({
      id: l.id,
      symbol: l.symbol,
      type: String(l.type || '').toUpperCase(),
      side: l.side,
      funding: parseFloat(l.funding || '0') || 0,
      fee: parseFloat(l.fee || '0') || 0,
      cashFlow: parseFloat(l.cashFlow || '0') || 0,
      tradeId: l.tradeId || '',
      orderId: l.orderId || '',
      transactionTime: parseInt(l.transactionTime || '0', 10),
    }));
  },

  /**
   * Enriches closed positions by correlating /v5/execution/list, /v5/order/history,
   * and /v5/account/transaction-log so openFee, closeFee, fundingFee, orderType, SL, and TP are exact.
   */
  _enrichClosedPositions({
    positions = [],
    executions = [],
    orderHistory = [],
    transactionLogs = [],
    resolvedTradeMode = '',
  }) {
    // Only actual Trade executions represent position opens/closes (never 8h Funding settlements)
    const tradeExecutions = executions.filter((e) => !e.execType || e.execType === 'Trade');

    // Walk chronologically per (symbol, side) so a trade never steals an earlier trade's opening fill
    const sortedPositions = [...positions].sort((a, b) => (a.closedTime || 0) - (b.closedTime || 0));
    const prevBySymbolSide = new Map();
    const enrichedById = new Map();

    for (const pos of sortedPositions) {
      const closingExecs = tradeExecutions.filter(
        (exec) =>
          exec.orderId === pos.id ||
          (exec.symbol === pos.symbol &&
            exec.closedSize > 0 &&
            Math.abs(exec.execTime - pos.closedTime) < 10000)
      );

      const entrySide = pos.side === 'LONG' ? 'Buy' : 'Sell';
      const symSideKey = `${pos.symbol}_${pos.side}`;
      const prevState = prevBySymbolSide.get(symSideKey) || null;
      const prevClosedTime = prevState ? prevState.closedTime : 0;

      // Prefer an actual Trade opening fill strictly after the previous close on this symbol/side
      const openingFillAfterPrev = tradeExecutions
        .filter(
          (exec) =>
            exec.symbol === pos.symbol &&
            exec.side === entrySide &&
            exec.closedSize === 0 &&
            exec.execTime > prevClosedTime &&
            exec.execTime <= pos.closedTime
        )
        .sort((a, b) => b.execTime - a.execTime)[0];

      // Also check orderHistory for an opening Filled order after prevClosedTime (fallback if execution/list didn't include it)
      const openingOrderAfterPrev = openingFillAfterPrev
        ? orderHistory.find((o) => o.orderId === openingFillAfterPrev.orderId) || null
        : orderHistory
            .filter(
              (o) =>
                o.symbol === pos.symbol &&
                o.side === entrySide &&
                !o.reduceOnly &&
                o.orderStatus === 'Filled' &&
                o.updatedTime > prevClosedTime &&
                o.updatedTime <= pos.closedTime
            )
            .sort((a, b) => b.updatedTime - a.updatedTime)[0] || null;

      // If no new opening fill occurred after prevClosedTime, only reuse prevState.openTime for a partial close (same entryPrice)
      const isPartialCloseSameEntry =
        !openingFillAfterPrev &&
        !openingOrderAfterPrev &&
        prevState?.openTime &&
        prevState.entryPrice > 0 &&
        pos.entryPrice > 0 &&
        Math.abs(pos.entryPrice - prevState.entryPrice) / prevState.entryPrice <= 0.0001;

      const openTime =
        openingFillAfterPrev?.execTime ??
        (openingOrderAfterPrev?.updatedTime > 0 ? openingOrderAfterPrev.updatedTime : null) ??
        (isPartialCloseSameEntry ? prevState.openTime : null);

      prevBySymbolSide.set(symSideKey, {
        closedTime: pos.closedTime,
        openTime,
        entryPrice: pos.entryPrice,
      });

      const openingExecs = openingFillAfterPrev
        ? tradeExecutions.filter((exec) => exec.orderId === openingFillAfterPrev.orderId)
        : [];
      const totalOpenQty = openingExecs.reduce((sum, e) => sum + Math.abs(e.execQty), 0);
      const rawOpenFee = openingExecs.reduce((sum, e) => sum + Math.abs(e.execFee), 0);
      const openFeeRatio =
        totalOpenQty > 0 && pos.qty > 0 && totalOpenQty > pos.qty
          ? pos.qty / totalOpenQty
          : 1;
      const execOpenFee = Number((rawOpenFee * openFeeRatio).toFixed(4));
      const execCloseFee = Number(
        closingExecs.reduce((sum, e) => sum + Math.abs(e.execFee), 0).toFixed(4)
      );
      const openFee = pos.openFee > 0 ? Number(pos.openFee.toFixed(4)) : execOpenFee;
      const closeFee = pos.closeFee > 0 ? Number(pos.closeFee.toFixed(4)) : execCloseFee;
      const totalFees = Number((openFee + closeFee).toFixed(4));

      // Correlate order history for exact orderType, stopLoss, and takeProfit
      const closingOrder = orderHistory.find((o) => o.orderId === pos.id) || null;
      const openingOrder = openingOrderAfterPrev;

      const windowStart = (openTime || pos.closedTime - 86400000) - 5000;
      const windowEnd = pos.closedTime + 5000;
      const symbolOrdersInWindow = orderHistory.filter(
        (o) => o.symbol === pos.symbol && o.updatedTime >= windowStart && o.updatedTime <= windowEnd
      );

      const slOrder = symbolOrdersInWindow.find(
        (o) =>
          o.triggerPrice > 0 &&
          (o.stopOrderType.includes('StopLoss') || o.stopOrderType === 'TrailingStop')
      );
      const tpOrder = symbolOrdersInWindow.find(
        (o) => o.triggerPrice > 0 && o.stopOrderType.includes('TakeProfit')
      );

      const cachedProt = liveProtectionCache.get(`${pos.symbol}_${pos.side}`);
      const resolvedStopLoss =
        (openingOrder?.stopLoss > 0 ? openingOrder.stopLoss : null) ??
        (closingOrder?.stopOrderType?.includes('StopLoss') && closingOrder.triggerPrice > 0
          ? closingOrder.triggerPrice
          : null) ??
        slOrder?.triggerPrice ??
        pos.stopLoss ??
        cachedProt?.stopLoss ??
        null;

      const resolvedTakeProfit =
        (openingOrder?.takeProfit > 0 ? openingOrder.takeProfit : null) ??
        (closingOrder?.stopOrderType?.includes('TakeProfit') && closingOrder.triggerPrice > 0
          ? closingOrder.triggerPrice
          : null) ??
        tpOrder?.triggerPrice ??
        pos.target ??
        pos.takeProfit ??
        cachedProt?.takeProfit ??
        null;

      const resolvedOrderType =
        openingOrder?.orderType || closingOrder?.orderType || pos.orderType || 'Market';

      // Correlate funding fees from /v5/account/transaction-log
      const fundingLogs = transactionLogs.filter(
        (l) =>
          l.symbol === pos.symbol &&
          (l.type === 'SETTLEMENT' || l.type === 'FUNDING') &&
          l.transactionTime >= (openTime || pos.closedTime - 86400000) &&
          l.transactionTime <= pos.closedTime + 5000
      );
      const fundingFee = Number(
        fundingLogs.reduce((sum, l) => sum + (l.funding || l.cashFlow || 0), 0).toFixed(4)
      );

      // Bybit's closedPnl already includes opening, closing, and funding fees
      const netPnL = Number(pos.closedPnl.toFixed(2));
      const enriched = {
        ...pos,
        tradeMode: pos.tradeMode || resolvedTradeMode || undefined,
        orderType: resolvedOrderType,
        openTime,
        stopLoss: resolvedStopLoss,
        target: resolvedTakeProfit,
        openFee,
        closeFee,
        fundingFee,
        fee: totalFees,
        netPnL,
        isWin: netPnL > 0,
        isLoss: netPnL < 0,
        isBreakeven: netPnL === 0,
        enrichedV2: true,
        repairedOpenTimeV2: true,
      };
      enrichedById.set(pos.id || `${pos.symbol}_${pos.closedTime}`, enriched);
    }

    return positions.map(
      (pos) => enrichedById.get(pos.id || `${pos.symbol}_${pos.closedTime}`) || pos
    );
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
          const [executions, orderHistory, transactionLogs] = await Promise.all([
            this.getExecutions({ category, startTime: startOfDay, endTime: endOfDay, limit: 100 }).catch(() => []),
            this.getOrderHistory({ category, startTime: startOfDay, endTime: endOfDay, limit: 50 }).catch(() => []),
            this.getTransactionLog({ category, startTime: startOfDay, endTime: endOfDay, limit: 50 }).catch(() => []),
          ]);

          liveTrades = this._enrichClosedPositions({
            positions: closedPositions,
            executions,
            orderHistory,
            transactionLogs,
          });

          // Auto-archive fetched live trades so they are never lost even after 7 days on Demo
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
    await ensureProtectionCacheLoaded();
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
        const repairedChanges = [];
        archiveCache = rows.map((r) => {
          const base = {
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
          };
          if (base.rawBybit && !base.repairedSideFeeV1) {
            const raw = base.rawBybit;
            const fixedSide = String(raw.side || '').toLowerCase() === 'sell' ? 'LONG' : 'SHORT';
            const fixedOpenFee = Math.abs(parseFloat(raw.openFee || '0')) || 0;
            const fixedCloseFee = Math.abs(parseFloat(raw.closeFee || '0')) || 0;
            const fixedFee =
              fixedOpenFee + fixedCloseFee > 0
                ? Number((fixedOpenFee + fixedCloseFee).toFixed(4))
                : base.fee;
            const entryNum = parseFloat(raw.avgEntryPrice || raw.orderPrice || '0') || base.entryPrice;
            const exitNum = parseFloat(raw.avgExitPrice || '0') || base.exitPrice;
            const qtyNum = parseFloat(raw.closedSize || raw.qty || '0') || base.qty;
            const levNum = parseFloat(raw.leverage || '1') || base.leverage || 1;
            const closedPnlNum = parseFloat(raw.closedPnl ?? base.closedPnl ?? 0);
            const margin = levNum > 0 ? (entryNum * qtyNum) / levNum : entryNum * qtyNum;
            const fixedRoi = margin > 0 ? Number(((closedPnlNum / margin) * 100).toFixed(2)) : base.roi;
            const repaired = {
              ...base,
              side: fixedSide,
              entryPrice: entryNum,
              exitPrice: exitNum,
              qty: qtyNum,
              leverage: levNum,
              closedPnl: closedPnlNum,
              netPnL: Number(closedPnlNum.toFixed(2)),
              roi: fixedRoi,
              openFee: Number(fixedOpenFee.toFixed(4)),
              closeFee: Number(fixedCloseFee.toFixed(4)),
              fee: fixedFee,
              orderType: raw.orderType || base.orderType || 'Market',
              repairedSideFeeV1: true,
            };
            repairedChanges.push(repaired);
            return repaired;
          }
          return base;
        });
        archiveLoadedFromDb = true;
        if (repairedChanges.length > 0) {
          await this.upsertArchiveToDb(repairedChanges).catch((err) => {
            console.warn('[BybitService] Failed to persist repaired trades to DB:', err.message);
          });
        }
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
            direction: sql`excluded.direction`,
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
        if (!prev.repairedSideFeeV1 && t.repairedSideFeeV1) {
          if (t.side && t.side !== prev.side) updates.side = t.side;
          if (t.openFee != null) updates.openFee = t.openFee;
          if (t.closeFee != null) updates.closeFee = t.closeFee;
          if (t.fee > 0 && t.fee !== prev.fee) updates.fee = t.fee;
          updates.repairedSideFeeV1 = true;
        }
        if (!prev.repairedOpenTimeV2 && t.repairedOpenTimeV2) {
          const validOpenTime =
            t.openTime && t.openTime < (prev.closedTime || t.closedTime) ? t.openTime : null;
          if (validOpenTime !== prev.openTime) {
            updates.openTime = validOpenTime;
          }
          updates.repairedOpenTimeV2 = true;
        } else if (!prev.openTime && t.openTime && t.openTime < (prev.closedTime || t.closedTime)) {
          updates.openTime = t.openTime;
        }
        if (!prev.tradeMode && t.tradeMode) {
          updates.tradeMode = t.tradeMode;
        }
        if (!prev.orderType && t.orderType) {
          updates.orderType = t.orderType;
        }
        if (prev.stopLoss == null && t.stopLoss != null) {
          updates.stopLoss = t.stopLoss;
        }
        if (prev.target == null && t.target != null) {
          updates.target = t.target;
        }
        if (prev.openFee == null && t.openFee != null) {
          updates.openFee = t.openFee;
        }
        if (prev.closeFee == null && t.closeFee != null) {
          updates.closeFee = t.closeFee;
        }
        if (prev.fundingFee == null && t.fundingFee != null) {
          updates.fundingFee = t.fundingFee;
        }
        if ((!prev.fee || prev.fee === 0) && t.fee > 0) {
          updates.fee = t.fee;
        }
        if (!prev.enrichedV2 && t.enrichedV2) {
          updates.enrichedV2 = true;
        }
        if (!prev.repairedOpenTimeV2 && t.repairedOpenTimeV2) {
          updates.repairedOpenTimeV2 = true;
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
      return !prev || !prev.tradeMode || !prev.enrichedV2 || !prev.repairedOpenTimeV2;
    });

    if (!hasNewOrNeedsBackfill) {
      return {
        fetchedCount: positions.length,
        newArchivedCount: 0,
        totalArchived: existing.length,
        lookbackDays,
      };
    }

    // 2. Fetch executions, order history, transaction log, and account info in parallel
    let executions = [];
    let orderHistory = [];
    let transactionLogs = [];
    let accountMarginMode = '';
    try {
      const [execs, orders, txLogs, accountInfo] = await Promise.all([
        this.getExecutions({ category, startTime, endTime, limit: 100 }).catch(() => []),
        this.getOrderHistory({ category, startTime, endTime, limit: 50 }).catch(() => []),
        this.getTransactionLog({ category, startTime, endTime, limit: 50 }).catch(() => []),
        this.request({ endpoint: '/v5/account/info', params: {} }).catch(() => null),
      ]);
      executions = execs;
      orderHistory = orders;
      transactionLogs = txLogs;
      accountMarginMode = String(accountInfo?.marginMode || '').toUpperCase();
    } catch (e) {
      console.warn('[BybitService] Enrichment fetch error:', e.message);
    }

    const resolvedTradeMode =
      accountMarginMode === 'ISOLATED_MARGIN'
        ? 'Isolated'
        : accountMarginMode === 'PORTFOLIO_MARGIN'
          ? 'Portfolio'
          : 'Cross';

    // 3. Correlate all 4 endpoints
    const normalized = this._enrichClosedPositions({
      positions,
      executions,
      orderHistory,
      transactionLogs,
      resolvedTradeMode,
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
    const parsedTrades = parseBybitCsvText(csvContent);
    await this.ensureArchiveLoaded();
    const existingArchive = this.loadArchive();
    const uniqueTradesToArchive = deduplicateParsedCsvTrades(parsedTrades, existingArchive);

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

    await ensureOpenTimeCacheLoaded();

    const activePosKeys = new Set(
      activeRawPositions.map((p) => `${p.symbol}_${p.positionIdx || 0}`)
    );
    let openTimeCacheDirty = false;
    for (const cachedKey of liveOpenTimeCache.keys()) {
      if (!activePosKeys.has(cachedKey)) {
        liveOpenTimeCache.delete(cachedKey);
        openTimeCacheDirty = true;
      }
    }

    // Resolve true opening fill time once per newly opened position (and cache in PostgreSQL)
    // so partial closes and multi-day holds keep exact openTime without falling back to symbol slot createdTime.
    const openMetaByPosition = new Map();
    const positionsToResolve = [];
    for (const p of activeRawPositions) {
      const posKey = `${p.symbol}_${p.positionIdx || 0}`;
      const normSide = p.side?.toLowerCase() === 'buy' ? 'LONG' : 'SHORT';
      const cached = liveOpenTimeCache.get(posKey);
      if (cached && cached.side === normSide && cached.openTime) {
        openMetaByPosition.set(posKey, {
          openTime: cached.openTime,
          openOrderId: cached.openOrderId || null,
        });
      } else {
        positionsToResolve.push({ p, posKey, normSide });
      }
    }

    await Promise.all(
      positionsToResolve.map(async ({ p, posKey, normSide }) => {
        try {
          const entrySide = p.side?.toLowerCase() === 'buy' ? 'Buy' : 'Sell';
          let remainingSize = parseFloat(p.size || '0');
          let currentOpenTime = null;
          let currentOpenOrderId = null;

          const now = Date.now();
          const maxWindows = 6; // Up to ~42 days back in <= 7-day Bybit chunks
          for (let w = 0; w < maxWindows && remainingSize > 1e-8; w += 1) {
            const endTime = now - w * MAX_CHUNK_MS;
            const startTime = endTime - MAX_CHUNK_MS;
            const execRes = await this.request({
              endpoint: '/v5/execution/list',
              params: { category, symbol: p.symbol, startTime, endTime, limit: 100 },
            });
            const fills = (execRes?.list || [])
              .filter((e) => !e.execType || e.execType === 'Trade')
              .map((e) => ({
                orderId: e.orderId || null,
                side: e.side,
                execQty: parseFloat(e.execQty || '0'),
                closedSize: parseFloat(e.closedSize || '0'),
                execTime: parseInt(e.execTime || '0', 10),
              }))
              .sort((a, b) => b.execTime - a.execTime);

            for (const fill of fills) {
              if (fill.closedSize > 0) {
                remainingSize += fill.closedSize;
              }
              if (fill.side === entrySide && fill.execQty > 0) {
                remainingSize -= fill.execQty;
                currentOpenTime = fill.execTime;
                currentOpenOrderId = fill.orderId;
                if (remainingSize <= 1e-8) break;
              }
            }
          }

          if (currentOpenTime) {
            const meta = {
              side: normSide,
              openTime: currentOpenTime,
              openOrderId: currentOpenOrderId,
            };
            openMetaByPosition.set(posKey, {
              openTime: currentOpenTime,
              openOrderId: currentOpenOrderId,
            });
            liveOpenTimeCache.set(posKey, meta);
            openTimeCacheDirty = true;
          }
        } catch {
          // Non-fatal fallback to position createdTime/updatedTime
        }
      })
    );

    if (openTimeCacheDirty) {
      persistOpenTimeCache();
    }

    return activeRawPositions.map((p) => {
      const posKey = `${p.symbol}_${p.positionIdx || 0}`;
      const openMeta = openMetaByPosition.get(posKey);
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
        openOrderId: openMeta?.openOrderId || null,
        createdTime:
          openMeta?.openTime ||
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

    await ensureProtectionCacheLoaded();
    let protChanged = false;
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
        const prev = liveProtectionCache.get(key);
        if (!prev || prev.stopLoss !== resolvedSl || prev.takeProfit !== resolvedTp) {
          liveProtectionCache.set(key, {
            stopLoss: resolvedSl,
            takeProfit: resolvedTp,
            updatedAt: Date.now(),
          });
          protChanged = true;
        }
      }
    }
    if (protChanged) {
      persistProtectionCache();
    }

    return { positions, openOrders };
  },
};
