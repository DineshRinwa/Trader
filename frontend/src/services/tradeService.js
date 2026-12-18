import { apiClient } from './apiClient';
import { calculateTradeNetPnL, calculateRMultiple } from '@/utils/calculations';

const ENDPOINT = 'trades';

export const tradeService = {
  /**
   * Retrieves all trades from the production database.
   * Returns empty array if no trades have been logged yet.
   */
  getAll: async () => {
    const list = await apiClient.get(ENDPOINT);
    return Array.isArray(list) ? list : [];
  },

  /**
   * Creates a new trade with calculated Net P&L and R-Multiple
   */
  create: async (rawTrade) => {
    const netPnL = calculateTradeNetPnL({
      entry: rawTrade.entry,
      exit: rawTrade.exit,
      quantity: rawTrade.quantity,
      direction: rawTrade.direction,
      fees: rawTrade.fees,
    });

    const rMultiple = calculateRMultiple({
      netPnL,
      entry: rawTrade.entry,
      stopLoss: rawTrade.stopLoss,
      quantity: rawTrade.quantity,
    });

    const newTrade = {
      id: `trd-${Date.now()}`,
      createdAt: new Date().toISOString(),
      ...rawTrade,
      netPnL,
      rMultiple,
    };

    return apiClient.post(ENDPOINT, newTrade);
  },

  /**
   * Updates an existing trade
   */
  update: async (id, rawTrade) => {
    const netPnL = calculateTradeNetPnL({
      entry: rawTrade.entry,
      exit: rawTrade.exit,
      quantity: rawTrade.quantity,
      direction: rawTrade.direction,
      fees: rawTrade.fees,
    });

    const rMultiple = calculateRMultiple({
      netPnL,
      entry: rawTrade.entry,
      stopLoss: rawTrade.stopLoss,
      quantity: rawTrade.quantity,
    });

    return apiClient.put(ENDPOINT, id, {
      ...rawTrade,
      netPnL,
      rMultiple,
    });
  },

  /**
   * Deletes a trade by ID
   */
  delete: async (id) => {
    return apiClient.delete(ENDPOINT, id);
  },
};
