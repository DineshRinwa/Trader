import { pgTable, text, timestamp, uuid, jsonb } from 'drizzle-orm/pg-core';
import { patterns } from './patterns.js';

export const dayNotes = pgTable('day_notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  date: text('date').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  patternId: uuid('pattern_id').references(() => patterns.id, { onDelete: 'set null' }),
  labels: jsonb('labels').default([]).notNull(),
  images: jsonb('images').default([]).notNull(),
  videoUrl: text('video_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dayMacros = pgTable('day_macros', {
  id: uuid('id').defaultRandom().primaryKey(),
  date: text('date').notNull().unique(),
  event: text('event'),
  volatility: text('volatility'),
  session: text('session'),
  summary: text('summary'),
  labels: jsonb('labels').default([]).notNull(),
  images: jsonb('images').default([]).notNull(),
  videoUrl: text('video_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
