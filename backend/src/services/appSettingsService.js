import { eq, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { appSettings } from '../db/schema/appSettings.js';

let tableReady = false;

async function ensureTable() {
  if (tableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "app_settings" (
      "key" text PRIMARY KEY NOT NULL,
      "value" jsonb NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
  `);
  tableReady = true;
}

export const appSettingsService = {
  async get(key) {
    try {
      await ensureTable();
      const [row] = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, key))
        .limit(1);
      return row?.value ?? null;
    } catch (err) {
      console.warn(`[AppSettings] Failed to read "${key}":`, err.message);
      return null;
    }
  },

  async set(key, value) {
    try {
      await ensureTable();
      await db
        .insert(appSettings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value, updatedAt: new Date() },
        });
      return true;
    } catch (err) {
      console.warn(`[AppSettings] Failed to write "${key}":`, err.message);
      return false;
    }
  },

  async remove(key) {
    try {
      await ensureTable();
      await db.delete(appSettings).where(eq(appSettings.key, key));
      return true;
    } catch (err) {
      console.warn(`[AppSettings] Failed to delete "${key}":`, err.message);
      return false;
    }
  },
};
