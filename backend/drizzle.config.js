import { defineConfig } from 'drizzle-kit';
import dotenv from 'dotenv';

dotenv.config();

// Prevent self-signed cert chain verification rejection for cloud databases (Supabase / Neon)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

export default defineConfig({
  schema: './src/db/schema/index.js',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/trading_tracker',
  },
});
