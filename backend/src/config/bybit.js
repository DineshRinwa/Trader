import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_FILE = path.resolve(__dirname, '../../.bybit_config.json');

export const BYBIT_ENVIRONMENTS = {
  DEMO: {
    id: 'demo',
    label: 'Bybit Demo Trading (api-demo.bybit.com)',
    baseUrl: 'https://api-demo.bybit.com',
  },
  TESTNET: {
    id: 'testnet',
    label: 'Bybit Testnet (api-testnet.bybit.com)',
    baseUrl: 'https://api-testnet.bybit.com',
  },
  MAINNET: {
    id: 'mainnet',
    label: 'Bybit Live / Mainnet (api.bybit.com)',
    baseUrl: 'https://api.bybit.com',
  },
};

/**
 * Loads stored Bybit configuration from environment variables (.env) or fallback config file
 */
export function loadBybitConfig() {
  // 1. Primary Source: Environment variables from .env
  if (process.env.BYBIT_API_KEY && process.env.BYBIT_API_SECRET) {
    return {
      apiKey: process.env.BYBIT_API_KEY.trim(),
      apiSecret: process.env.BYBIT_API_SECRET.trim(),
      environment: (process.env.BYBIT_ENV || 'demo').toLowerCase().trim(),
      isConfigured: true,
      source: 'env',
    };
  }

  // 2. Fallback config file if present
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf8');
      const parsed = JSON.parse(data);
      if (parsed.apiKey && parsed.apiSecret) {
        return {
          apiKey: parsed.apiKey.trim(),
          apiSecret: parsed.apiSecret.trim(),
          environment: (parsed.environment || 'demo').toLowerCase().trim(),
          isConfigured: true,
          source: 'file',
        };
      }
    }
  } catch (err) {
    console.warn('[BybitConfig] Error reading config file:', err.message);
  }

  return {
    apiKey: null,
    apiSecret: null,
    environment: (process.env.BYBIT_ENV || 'demo').toLowerCase().trim(),
    isConfigured: false,
  };
}

/**
 * Persists Bybit API credentials securely
 */
export function saveBybitConfig({ apiKey, apiSecret, environment = 'demo' }) {
  const config = {
    apiKey: apiKey.trim(),
    apiSecret: apiSecret.trim(),
    environment: environment.toLowerCase(),
    updatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  return { ...config, isConfigured: true };
}

/**
 * Removes stored Bybit credentials
 */
export function clearBybitConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      fs.unlinkSync(CONFIG_FILE);
    }
  } catch (err) {
    console.warn('[BybitConfig] Error removing config file:', err.message);
  }
}

/**
 * Resolves the base URL for the selected environment
 */
export function getBybitBaseUrl(environment = 'demo') {
  const envKey = (environment || 'demo').toUpperCase();
  return BYBIT_ENVIRONMENTS[envKey]?.baseUrl || BYBIT_ENVIRONMENTS.DEMO.baseUrl;
}

/**
 * Checks if Bybit is configured
 */
export function isBybitConnected() {
  const config = loadBybitConfig();
  return Boolean(config.isConfigured && config.apiKey && config.apiSecret);
}
