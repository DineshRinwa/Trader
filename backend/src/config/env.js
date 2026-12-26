import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const authSecret = process.env.AUTH_SECRET || process.env.JWT_SECRET || (isProd ? '' : 'dev_secret_key_12345');
const ownerPassword = process.env.OWNER_PASSWORD || (isProd ? '' : 'dinesh10');

if (isProd && (!authSecret || !ownerPassword)) {
  throw new Error('Missing required production secrets: set AUTH_SECRET and OWNER_PASSWORD in environment.');
}

export const ENV = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: nodeEnv,
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/trading_tracker',
  GOOGLE: {
    CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
    CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
    REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/v1/auth/google/callback',
    FOLDER_ID: process.env.GOOGLE_DRIVE_FOLDER_ID || '',
  },
  BYBIT: {
    API_KEY: process.env.BYBIT_API_KEY || '',
    API_SECRET: process.env.BYBIT_API_SECRET || '',
    ENV: process.env.BYBIT_ENV || 'demo',
  },
  JWT_SECRET: process.env.JWT_SECRET || (isProd ? '' : 'dev_secret_key_12345'),
  AUTH_SECRET: authSecret,
  OWNER_PASSWORD: ownerPassword,
};
