export const PERIOD_FILTERS = {
  DAY: 'DAY',
  WEEKLY: 'WEEKLY',
  MONTHLY: 'MONTHLY',
  QUARTERLY: 'QUARTERLY',
  SIX_MONTH: '6M',
  YEAR: 'YEAR',
};

export const PERIOD_LABELS = [
  { value: PERIOD_FILTERS.DAY, label: 'Day', bucket: 'hour' },
  { value: PERIOD_FILTERS.WEEKLY, label: 'Weekly', bucket: 'day' },
  { value: PERIOD_FILTERS.MONTHLY, label: 'Monthly', bucket: 'day' },
  { value: PERIOD_FILTERS.QUARTERLY, label: 'Quarterly', bucket: 'week' },
  { value: PERIOD_FILTERS.SIX_MONTH, label: '6 Month', bucket: 'week' },
  { value: PERIOD_FILTERS.YEAR, label: 'Year', bucket: 'month' },
];

/**
 * Chart timeframes displayed in the Day Detail Gallery
 * from Excalidraw: "show currenty hour img, 4h if not in 4h, 1day img, weakly, monthly"
 */
export const MARKET_VIEW_TIMEFRAMES = [
  { key: '1h', label: '1 Hour', description: 'Current hour execution timeframe' },
  { key: '4h', label: '4 Hour', description: 'Intermediate trend timeframe' },
  { key: '1D', label: '1 Day', description: 'Daily market structure' },
  { key: '1W', label: 'Weekly', description: 'Higher timeframe weekly context' },
  { key: '1M', label: 'Monthly', description: 'Macro monthly bias' },
];
