import { pgTable, text, timestamp, uuid, jsonb, boolean } from 'drizzle-orm/pg-core';
import { patterns } from './patterns.js';

export const tradeJournals = pgTable('trade_journals', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderKey: text('order_key').notNull().unique(),
  bybitOrderId: text('bybit_order_id'),
  tradeId: text('trade_id'),
  patternId: uuid('pattern_id').references(() => patterns.id, { onDelete: 'set null' }),
  symbol: text('symbol').notNull(),
  side: text('side').default('LONG').notNull(),
  orderType: text('order_type').default('LIMIT').notNull(),
  status: text('status').default('PRE_TRADE').notNull(),
  entryPrice: text('entry_price'),
  stopLoss: text('stop_loss'),
  takeProfit: text('take_profit'),

  // Stage 1: Pre-Trade & Entry Psychology
  entryReason: text('entry_reason'),
  marketCondition: text('market_condition'),
  coinCondition: text('coin_condition'),
  liq7d: text('liq_7d'),
  liq30d: text('liq_30d'),
  session: text('session'),
  plannedExit: text('planned_exit'),
  prePsychology: text('pre_psychology'),

  // Stage 2: Monitoring & Stop-Loss Hit Review
  slReason: text('sl_reason'),
  volumeCondition: text('volume_condition').default('NORMAL'),

  // Stage 3: TP Hit & Post-Trade Reflection
  exitMarketCondition: text('exit_market_condition'),
  exitSession: text('exit_session'),
  liqHit: text('liq_hit'),
  postPsychology: text('post_psychology'),
  mistakes: text('mistakes'),
  mistakeTags: jsonb('mistake_tags').default([]).notNull(),
  followedPlan: boolean('followed_plan'),
  bestExecution: text('best_execution'),
  nextTimeImprovement: text('next_time_improvement'),

  // Multiple images per condition
  preImages: jsonb('pre_images').default([]).notNull(),
  slImages: jsonb('sl_images').default([]).notNull(),
  tpImages: jsonb('tp_images').default([]).notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
