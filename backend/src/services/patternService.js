import { eq, and, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { patterns } from '../db/schema/patterns.js';
import { trades } from '../db/schema/trades.js';
import { sanitizeYouTubeUrl } from '../utils/youtube.js';

let patternColsEnsured = false;
async function ensurePatternCols() {
  if (patternColsEnsured) return;
  try {
    await db.execute(sql`
      ALTER TABLE "patterns" ADD COLUMN IF NOT EXISTS "playbook_url" text;
      ALTER TABLE "patterns" ADD COLUMN IF NOT EXISTS "video_url" text;
    `);
    patternColsEnsured = true;
  } catch {
    // Non-fatal if offline
  }
}

export const patternService = {
  /**
   * Retrieves all patterns (optionally filtered by archived status)
   */
  async getAll({ userId, includeArchived = true } = {}) {
    try {
      await ensurePatternCols();
      let query = db.select().from(patterns);
      if (!includeArchived) {
        query = query.where(eq(patterns.isArchived, false));
      }
      return await query.orderBy(patterns.createdAt);
    } catch (err) {
      console.warn('[PatternService] DB query failed, returning fallback defaults:', err.message);
      return [
        { id: 'pat-1', name: 'Bull Flag', category: 'CHART_PATTERN', direction: 'BULLISH', timeframe: '5m', defaultRisk: '100', isArchived: false },
        { id: 'pat-2', name: 'Key Level Breakout', category: 'SUPPORT_RESISTANCE', direction: 'BULLISH', timeframe: '15m', defaultRisk: '100', isArchived: false },
        { id: 'pat-3', name: 'Head & Shoulders', category: 'CHART_PATTERN', direction: 'BEARISH', timeframe: '1h', defaultRisk: '100', isArchived: false },
        { id: 'pat-4', name: 'Range Reversal', category: 'MEAN_REVERSION', direction: 'BULLISH', timeframe: '15m', defaultRisk: '100', isArchived: false },
        { id: 'pat-5', name: 'Trend Pullback', category: 'TREND_FOLLOWING', direction: 'BULLISH', timeframe: '1h', defaultRisk: '100', isArchived: false },
      ];
    }
  },

  /**
   * Retrieves single pattern by ID
   */
  async getById(id) {
    const result = await db.select().from(patterns).where(eq(patterns.id, id));
    return result[0] || null;
  },

  /**
   * Creates a new pattern (PAT-01)
   */
  async create(data) {
    await ensurePatternCols();
    const videoUrl = sanitizeYouTubeUrl(data.videoUrl);
    const result = await db.insert(patterns).values({
      name: data.name,
      category: data.category || 'CHART_PATTERN',
      direction: data.direction || 'BULLISH',
      timeframe: data.timeframe || '5m',
      defaultRisk: String(data.defaultRisk || 100.0),
      entryRules: data.entryRules,
      exitRules: data.exitRules,
      stopLossRule: data.stopLossRule,
      targetRule: data.targetRule,
      idealMarket: data.idealMarket,
      playbookUrl: data.playbookUrl ? String(data.playbookUrl).trim() : null,
      videoUrl: videoUrl ?? null,
      notes: data.notes,
    }).returning();
    return result[0];
  },

  /**
   * Updates pattern details
   */
  async update(id, data) {
    await ensurePatternCols();
    const nextData = { ...data, updatedAt: new Date() };
    if (data.playbookUrl !== undefined) {
      nextData.playbookUrl = data.playbookUrl ? String(data.playbookUrl).trim() : null;
    }
    if (data.videoUrl !== undefined) {
      nextData.videoUrl = sanitizeYouTubeUrl(data.videoUrl);
    }
    const result = await db.update(patterns)
      .set(nextData)
      .where(eq(patterns.id, id))
      .returning();
    return result[0];
  },

  /**
   * Archives or unarchives a pattern (PAT-02)
   */
  async setArchived(id, isArchived) {
    const result = await db.update(patterns)
      .set({ isArchived, updatedAt: new Date() })
      .where(eq(patterns.id, id))
      .returning();
    return result[0];
  },

  /**
   * Deletes a pattern only if no trades are attached (PAT-02)
   */
  async delete(id) {
    // Check if pattern has associated trades
    const associatedTrades = await db.select({ count: sql`count(*)` })
      .from(trades)
      .where(eq(trades.patternId, id));

    const tradeCount = Number(associatedTrades[0]?.count || 0);
    if (tradeCount > 0) {
      const error = new Error('Cannot delete pattern with associated trades. Use archive instead.');
      error.statusCode = 400;
      throw error;
    }

    await db.delete(patterns).where(eq(patterns.id, id));
    return { success: true };
  },
};

