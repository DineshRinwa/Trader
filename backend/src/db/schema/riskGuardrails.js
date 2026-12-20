import { pgTable, uuid, numeric, integer, boolean, timestamp } from 'drizzle-orm/pg-core';

export const riskGuardrails = pgTable('risk_guardrails', {
  id: uuid('id').defaultRandom().primaryKey(),
  dailyMaxLoss: numeric('daily_max_loss', { precision: 12, scale: 2 }).default('150.00').notNull(),
  maxTradesPerDay: integer('max_trades_per_day').default(5).notNull(),
  maxConsecutiveLosses: integer('max_consecutive_losses').default(3).notNull(),
  strategyDrawdownAlert: numeric('strategy_drawdown_alert', { precision: 12, scale: 2 }).default('500.00').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
