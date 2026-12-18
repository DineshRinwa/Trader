import { pgTable, text, timestamp, uuid, numeric, date, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users.js';
import { patterns } from './patterns.js';

export const trades = pgTable('trades', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  patternId: uuid('pattern_id').references(() => patterns.id, { onDelete: 'set null' }),
  externalId: text('external_id').unique(),
  source: text('source').default('manual').notNull(),
  symbol: text('symbol').notNull(),
  direction: text('direction').notNull(), // 'LONG' | 'SHORT'
  dateClosed: date('date_closed').notNull(),
  entry: numeric('entry', { precision: 16, scale: 4 }).notNull(),
  exit: numeric('exit', { precision: 16, scale: 4 }).notNull(),
  quantity: numeric('quantity', { precision: 16, scale: 4 }).notNull(),
  fees: numeric('fees', { precision: 12, scale: 2 }).default('0.00').notNull(),
  stopLoss: numeric('stop_loss', { precision: 16, scale: 4 }),
  target: numeric('target', { precision: 16, scale: 4 }),
  timeframe: text('timeframe').default('5m'),
  netPnL: numeric('net_pnl', { precision: 16, scale: 2 }).notNull(),
  rMultiple: numeric('r_multiple', { precision: 10, scale: 2 }),
  notes: text('notes'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

