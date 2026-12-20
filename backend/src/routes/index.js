import { Router } from 'express';
import patternRoutes from './patternRoutes.js';
import tradeRoutes from './tradeRoutes.js';
import driveRoutes from './driveRoutes.js';
import authRoutes from './authRoutes.js';
import accessPassRoutes from './accessPassRoutes.js';
import riskGuardrailRoutes from './riskGuardrailRoutes.js';
import bybitRoutes from './bybitRoutes.js';
import tradeJournalRoutes from './tradeJournalRoutes.js';
import dayContextRoutes from './dayContextRoutes.js';
import { testDbConnection } from '../config/db.js';

const router = Router();

router.use('/patterns', patternRoutes);
router.use('/trades', tradeRoutes);
router.use('/trade-journals', tradeJournalRoutes);
router.use('/day-context', dayContextRoutes);
router.use('/drive', driveRoutes);
router.use('/auth', authRoutes);
router.use('/access-passes', accessPassRoutes);
router.use('/risk-guardrails', riskGuardrailRoutes);
router.use('/bybit', bybitRoutes);

/**
 * Production Health & Diagnostics Endpoint
 * Actively checks database responsiveness and API status.
 */
router.get('/health', async (req, res) => {
  const isDbHealthy = await testDbConnection();

  const statusCode = isDbHealthy ? 200 : 503;
  res.status(statusCode).json({
    success: isDbHealthy,
    status: isDbHealthy ? 'operational' : 'database_unavailable',
    database: isDbHealthy ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
    service: 'Trading Pattern Performance Tracker API',
    uptimeSeconds: Math.floor(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
  });
});

export default router;
