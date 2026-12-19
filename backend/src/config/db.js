import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
import { ENV } from './env.js';
import * as schema from '../db/schema/index.js';

// Prevent self-signed cert chain verification rejection for cloud databases
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const { Pool } = pkg;

const isRemoteDb = ENV.DATABASE_URL?.includes('supabase.co') ||
  ENV.DATABASE_URL?.includes('pooler.supabase.com') ||
  ENV.DATABASE_URL?.includes('neon.tech') ||
  ENV.NODE_ENV === 'production';

export const pool = new Pool({
  connectionString: ENV.DATABASE_URL,
  ssl: isRemoteDb ? { rejectUnauthorized: false } : false,
});

export const db = drizzle(pool, { schema });

/**
 * Verifies active database connection
 */
export async function testDbConnection() {
  try {
    const client = await pool.connect();
    await client.query(`
      ALTER TABLE trades ALTER COLUMN pattern_id DROP NOT NULL;
      ALTER TABLE trades ADD COLUMN IF NOT EXISTS external_id text;
      ALTER TABLE trades ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
      ALTER TABLE trades ADD COLUMN IF NOT EXISTS metadata jsonb;
      CREATE UNIQUE INDEX IF NOT EXISTS trades_external_id_idx ON trades (external_id);
    `);
    console.log('✅ PostgreSQL database connected successfully.');
    client.release();
    const { initDriveTokensFromDb } = await import('./googleDrive.js');
    await initDriveTokensFromDb();
    return true;
  } catch (error) {
    console.warn('⚠️  Could not connect to PostgreSQL database:', error.message);
    console.warn('👉 Please configure DATABASE_URL in backend/.env with your Postgres instance.');
    return false;
  }
}

