import { bybitService } from './bybitService.js';
import { isBybitConnected } from '../config/bybit.js';

const DEFAULT_INTERVAL_MS = 1000; // 1 second real-time sync

const state = {
  isSyncing: false,
  lastSyncAt: null,
  lastNewCount: 0,
  lastTotalArchived: 0,
  lastError: null,
  intervalId: null,
  intervalMs: DEFAULT_INTERVAL_MS,
};

export const bybitAutoSync = {
  /**
   * Runs a single sync cycle against Bybit if credentials are configured.
   * Safe against concurrent overlapping invocations.
   */
  async runSync({ lookbackDays = 6, category = 'linear' } = {}) {
    if (state.isSyncing) {
      return { skipped: true, reason: 'sync_in_progress' };
    }
    if (!isBybitConnected()) {
      return { skipped: true, reason: 'not_connected' };
    }

    state.isSyncing = true;
    try {
      const result = await bybitService.autoSyncAndArchive({
        lookbackDays,
        category,
      });

      state.lastSyncAt = new Date().toISOString();
      state.lastNewCount = result.newArchivedCount || 0;
      state.lastTotalArchived = result.totalArchived || 0;
      state.lastError = null;

      if (state.lastNewCount > 0) {
        console.log(
          `[BybitAutoSync] Automatically fetched & archived ${state.lastNewCount} new trade(s) (total: ${state.lastTotalArchived})`
        );
      }

      return { skipped: false, ...result };
    } catch (err) {
      state.lastError = err.message;
      console.warn('[BybitAutoSync] Sync cycle failed:', err.message);
      return { skipped: false, error: err.message };
    } finally {
      state.isSyncing = false;
    }
  },

  /**
   * Starts the background polling worker for automatic trade fetching.
   */
  start({ intervalMs = DEFAULT_INTERVAL_MS, initialLookbackDays = 30 } = {}) {
    if (state.intervalId) {
      clearInterval(state.intervalId);
    }
    state.intervalMs = intervalMs;

    // Run initial catch-up sync shortly after boot (non-blocking)
    setTimeout(() => {
      this.runSync({ lookbackDays: initialLookbackDays }).catch(() => {});
    }, 2000);

    state.intervalId = setInterval(() => {
      this.runSync({ lookbackDays: 6 }).catch(() => {});
    }, intervalMs);

    console.log(`[BybitAutoSync] Background auto-sync enabled (every ${Math.round(intervalMs / 1000)}s)`);
  },

  stop() {
    if (state.intervalId) {
      clearInterval(state.intervalId);
      state.intervalId = null;
    }
  },

  getSyncStatus() {
    return {
      isSyncing: state.isSyncing,
      lastSyncAt: state.lastSyncAt,
      lastNewCount: state.lastNewCount,
      lastTotalArchived: state.lastTotalArchived,
      lastError: state.lastError,
      intervalSeconds: Math.round(state.intervalMs / 1000),
    };
  },
};
