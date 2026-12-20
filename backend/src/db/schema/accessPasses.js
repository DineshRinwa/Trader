import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core';

export const accessPasses = pgTable('access_passes', {
  id: uuid('id').defaultRandom().primaryKey(),
  label: text('label').notNull(),
  passcodeHash: text('passcode_hash').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  expiresAt: timestamp('expires_at'),
  lastUsedAt: timestamp('last_used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
