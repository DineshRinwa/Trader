import { pgTable, text, timestamp, uuid, boolean, numeric } from 'drizzle-orm/pg-core';
import { users } from './users.js';

export const patterns = pgTable('patterns', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  category: text('category').default('CHART_PATTERN').notNull(),
  direction: text('direction').default('BULLISH').notNull(),
  timeframe: text('timeframe').default('5m').notNull(),
  defaultRisk: numeric('default_risk', { precision: 12, scale: 2 }).default('100.00'),
  entryRules: text('entry_rules'),
  exitRules: text('exit_rules'),
  stopLossRule: text('stop_loss_rule'),
  targetRule: text('target_rule'),
  idealMarket: text('ideal_market'),
  playbookUrl: text('playbook_url'),
  videoUrl: text('video_url'),
  notes: text('notes'),
  isArchived: boolean('is_archived').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

