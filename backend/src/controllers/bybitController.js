import { bybitService } from '../services/bybitService.js';
import { bybitAutoSync } from '../services/bybitAutoSync.js';
import { enrichTradesWithRMultiple } from '../utils/decimalMath.js';
import { resolveSession } from '../middlewares/authMiddleware.js';
import {
  loadBybitConfig,
  saveBybitConfig,
  clearBybitConfig,
  isBybitConnected,
  BYBIT_ENVIRONMENTS,
} from '../config/bybit.js';

export const bybitController = {
  /**
   * Retrieves current Bybit API connection status, active environment, and live wallet balance
   */
  async getStatus(req, res, next) {
    try {
      const config = loadBybitConfig();

      if (!config.isConfigured || !config.apiKey) {
        return res.json({
          success: true,
          connected: false,
          environment: 'demo',
          environments: BYBIT_ENVIRONMENTS,
          balance: null,
        });
      }

      const auth = await resolveSession(req);
      const isAdmin = auth?.role === 'admin';

      // Mask API key only for authenticated Owner
      const maskedKey =
        isAdmin && config.apiKey
          ? config.apiKey.length > 8
            ? `${config.apiKey.slice(0, 4)}***${config.apiKey.slice(-4)}`
            : '****'
          : null;

      // Query live wallet balance to verify active connectivity
      let liveBalance = null;
      let isLive = true;
      let errorMsg = null;

      try {
        liveBalance = await bybitService.getWalletBalance();
      } catch (err) {
        isLive = false;
        errorMsg = err.message;
      }

      res.json({
        success: true,
        connected: isLive,
        environment: config.environment,
        environmentDetails: BYBIT_ENVIRONMENTS[config.environment.toUpperCase()],
        maskedKey,
        balance: liveBalance,
        warning: errorMsg,
        environments: BYBIT_ENVIRONMENTS,
        autoSync: bybitAutoSync.getSyncStatus(),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Connects and verifies Bybit API credentials
   */
  async connect(req, res, next) {
    try {
      const { apiKey, apiSecret, environment = 'demo' } = req.body;

      if (!apiKey || !apiSecret) {
        return res.status(400).json({
          success: false,
          error: { message: 'Bybit API Key and API Secret are required' },
        });
      }

      // Test credentials with live Bybit API endpoint before persisting
      const testResult = await bybitService.testConnection({
        apiKey,
        apiSecret,
        environment,
      });

      // Save credentials upon successful authentication
      const savedConfig = saveBybitConfig({
        apiKey,
        apiSecret,
        environment,
      });

      // Immediately trigger background trade sync for the newly connected account (Oct–Dec lookback)
      bybitAutoSync.runSync({ lookbackDays: 90 }).catch(() => {});

      res.status(200).json({
        success: true,
        message: `Successfully connected to ${environment.toUpperCase()} account`,
        environment: savedConfig.environment,
        balance: testResult.balance,
      });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: {
          code: 'BYBIT_AUTH_FAILED',
          message: err.message || 'Failed to authenticate with Bybit API. Check your Key and Secret.',
        },
      });
    }
  },

  /**
   * Disconnects Bybit credentials
   */
  async disconnect(req, res, next) {
    try {
      clearBybitConfig();
      res.status(200).json({
        success: true,
        message: 'Bybit account disconnected successfully',
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Retrieves closed trades from Bybit for a specific calendar date (YYYY-MM-DD)
   */
  async getTradesForDate(req, res, next) {
    try {
      if (!isBybitConnected()) {
        return res.json({
          success: true,
          connected: false,
          data: [],
          message: 'Bybit is not connected. Connect your Demo or Live API first.',
        });
      }

      const { date } = req.params;
      const { category = 'linear' } = req.query;

      if (!date || !date.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return res.status(400).json({
          success: false,
          error: { message: 'Valid date parameter (YYYY-MM-DD) is required' },
        });
      }

      const trades = await bybitService.getTradesForDate(date, category);

      res.json({
        success: true,
        connected: true,
        date,
        count: trades.length,
        data: trades,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Syncs closed trades across a custom time window
   */
  async syncTrades(req, res, next) {
    try {
      if (!isBybitConnected()) {
        return res.status(401).json({
          success: false,
          error: { message: 'Bybit is not connected' },
        });
      }

      const { category = 'linear', symbol, startTime, endTime, limit = 50 } = req.body;

      const trades = await bybitService.getClosedPnL({
        category,
        symbol,
        startTime,
        endTime,
        limit,
      });

      res.json({
        success: true,
        count: trades.length,
        data: trades,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Automatically syncs recent Bybit closed trades and archives them permanently to prevent 6-month data loss
   */
  async syncArchive(req, res, next) {
    try {
      if (!isBybitConnected()) {
        return res.status(401).json({
          success: false,
          error: { message: 'Bybit is not configured in .env' },
        });
      }

      const { lookbackDays = 60, category = 'linear' } = req.body || {};
      const result = await bybitService.autoSyncAndArchive({
        lookbackDays: Number(lookbackDays) || 60,
        category,
      });

      res.status(200).json({
        success: true,
        message: `Synced ${result.fetchedCount} trades from Bybit (${result.newArchivedCount} new archived)`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Retrieves live open positions and open limit orders from Bybit
   */
  async getLiveOrdersAndPositions(req, res, next) {
    try {
      if (!isBybitConnected()) {
        return res.json({
          success: true,
          connected: false,
          positions: [],
          openOrders: [],
        });
      }

      const { category = 'linear', settleCoin = 'USDT' } = req.query;
      const { positions, openOrders } = await bybitService.getLivePositionsAndOrders({
        category,
        settleCoin,
      });

      res.json({
        success: true,
        connected: true,
        positions,
        openOrders,
      });
    } catch (err) {
      // Transient network timeouts (e.g. UND_ERR_CONNECT_TIMEOUT) should not flood 500s on 1s polls
      const isNetworkErr = err?.name === 'TypeError' || err?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT';
      if (isNetworkErr) {
        console.warn(`[Bybit] Live poll network timeout: ${err?.cause?.code || err.message}`);
        return res.json({
          success: true,
          connected: true,
          stale: true,
          warning: 'Bybit API temporarily unreachable — retrying',
          positions: [],
          openOrders: [],
        });
      }
      next(err);
    }
  },

  /**
   * Retrieves all lifetime permanently archived trades
   */
  async getAllArchived(req, res, next) {
    try {
      await bybitService.ensureArchiveLoaded();
      const rawTrades = bybitService.loadArchive();
      const trades = enrichTradesWithRMultiple(rawTrades);
      const totalPnL = trades.reduce((sum, t) => sum + (Number(t.netPnL) || 0), 0);
      const wins = trades.filter((t) => (Number(t.netPnL) || 0) > 0).length;
      const losses = trades.filter((t) => (Number(t.netPnL) || 0) < 0).length;
      const rTrades = trades.filter((t) => t.rMultiple !== null && t.rMultiple !== undefined && !isNaN(Number(t.rMultiple)));
      const averageR = rTrades.length > 0
        ? Number((rTrades.reduce((sum, t) => sum + Number(t.rMultiple), 0) / rTrades.length).toFixed(2))
        : null;

      res.status(200).json({
        success: true,
        count: trades.length,
        summary: {
          totalTrades: trades.length,
          totalPnL: Number(totalPnL.toFixed(2)),
          wins,
          losses,
          winRate: trades.length > 0 ? Number(((wins / trades.length) * 100).toFixed(1)) : 0,
          averageR,
        },
        data: trades,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Backs up all lifetime permanently archived trades into a Google Drive Backups folder ($0 cost)
   */
  async backupToDrive(req, res, next) {
    try {
      const tokens = req.user?.googleTokens;
      const { folderId } = req.body || {};

      const result = await bybitService.exportToGoogleDrive({
        tokens,
        folderId,
      });

      res.status(200).json({
        success: true,
        message: `Successfully backed up ${result.totalTradesArchived} trades to Google Drive (${result.fileName})`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Imports a Bybit historical CSV file for trades older than 6 months
   */
  async importCsv(req, res, next) {
    try {
      const { csvContent } = req.body;
      if (!csvContent) {
        return res.status(400).json({
          success: false,
          error: { message: 'csvContent string is required' },
        });
      }

      const result = await bybitService.importBybitCsv(csvContent);

      res.status(200).json({
        success: true,
        message: `Imported ${result.importedCount} new historical trades into permanent storage`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
};
