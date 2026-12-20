import dns from 'node:dns';
import express from 'express';

// Prefer IPv4 so external API fetches (Bybit) do not time out on IPv6 NAT64 routes
dns.setDefaultResultOrder('ipv4first');
import cors from 'cors';
import helmet from 'helmet';
import { ENV } from './src/config/env.js';
import { testDbConnection } from './src/config/db.js';
import { initBybitConfig } from './src/config/bybit.js';
import apiRoutes from './src/routes/index.js';
import { errorHandler } from './src/middlewares/errorHandler.js';
import { bybitAutoSync } from './src/services/bybitAutoSync.js';

const app = express();
app.set('trust proxy', 1);

// Security & Parsing Middlewares
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({
  origin: [ENV.CLIENT_URL, 'http://localhost:3000', 'http://127.0.0.1:3000'],
  credentials: true,
}));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Root Welcome Route
app.get('/', (req, res) => {
  res.json({
    success: true,
    app: 'Nag Funds — Bybit Trading Journal API',
    status: 'running',
    apiBase: '/api/v1',
    health: '/api/v1/health',
  });
});

// API v1 Routing
app.use('/api/v1', apiRoutes);

// Global Error Handler
app.use(errorHandler);

// Start Server
async function startServer() {
  await testDbConnection();
  await initBybitConfig();

  app.listen(ENV.PORT, () => {
    console.log(`
🚀 Server running in ${ENV.NODE_ENV} mode
📡 API Base URL: http://localhost:${ENV.PORT}/api/v1
⚡ Client URL:   ${ENV.CLIENT_URL}
    `);
    bybitAutoSync.start();
  });
}

startServer();

