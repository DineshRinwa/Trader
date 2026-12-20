import { eq, and, or, desc, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { tradeJournals } from '../db/schema/tradeJournals.js';
import { trades } from '../db/schema/trades.js';

const ALLOWED_FIELDS = [
  'bybitOrderId',
  'tradeId',
  'patternId',
  'symbol',
  'side',
  'orderType',
  'status',
  'entryPrice',
  'stopLoss',
  'takeProfit',
  'entryReason',
  'marketCondition',
  'coinCondition',
  'liq7d',
  'liq30d',
  'session',
  'plannedExit',
  'prePsychology',
  'slReason',
  'volumeCondition',
  'exitMarketCondition',
  'exitSession',
  'liqHit',
  'postPsychology',
  'mistakes',
  'mistakeTags',
  'followedPlan',
  'bestExecution',
  'nextTimeImprovement',
  'preImages',
  'slImages',
  'tpImages',
];

function sanitizeImageArray(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && (item.url || item.fileId || item.dataUrl))
    .map((item) => ({
      id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileId: item.fileId || null,
      url: item.url || item.dataUrl || '',
      name: item.name || 'chart.png',
      caption: item.caption || '',
      uploadedAt: item.uploadedAt || new Date().toISOString(),
    }));
}

function buildJournalPatch(payload = {}) {
  const patch = {};
  for (const key of ALLOWED_FIELDS) {
    if (payload[key] !== undefined) {
      if (key === 'preImages' || key === 'slImages' || key === 'tpImages') {
        patch[key] = sanitizeImageArray(payload[key]);
      } else if (key === 'mistakeTags') {
        patch[key] = Array.isArray(payload[key])
          ? payload[key].map((v) => String(v || '').trim()).filter(Boolean)
          : [];
      } else if (key === 'followedPlan') {
        patch[key] = typeof payload[key] === 'boolean' ? payload[key] : null;
      } else if (key === 'patternId' || key === 'tradeId') {
        patch[key] = payload[key] || null;
      } else {
        patch[key] = payload[key];
      }
    }
  }
  patch.updatedAt = new Date();
  return patch;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function syncPatternToTrades(record) {
  if (!record) return;
  const rawOrderKey = String(record.orderKey || '');
  const strippedTradeId = rawOrderKey.startsWith('TRADE:') ? rawOrderKey.slice(6) : null;
  const candidates = [record.tradeId, strippedTradeId, record.bybitOrderId]
    .filter(Boolean)
    .map((v) => String(v));

  if (candidates.length === 0) return;

  const filters = [];
  for (const val of new Set(candidates)) {
    filters.push(eq(trades.externalId, val));
    if (UUID_RE.test(val)) {
      filters.push(eq(trades.id, val));
    }
  }

  try {
    await db
      .update(trades)
      .set({
        patternId: record.patternId || null,
        updatedAt: new Date(),
      })
      .where(filters.length === 1 ? filters[0] : or(...filters));
  } catch (err) {
    console.warn('[TradeJournalService] Could not sync patternId to trades:', err.message);
  }
}

let columnsEnsured = false;
async function ensureJournalColumns() {
  if (columnsEnsured) return;
  try {
    await db.execute(sql`
      ALTER TABLE "trade_journals"
      ADD COLUMN IF NOT EXISTS "followed_plan" boolean,
      ADD COLUMN IF NOT EXISTS "mistake_tags" jsonb DEFAULT '[]'::jsonb NOT NULL;
    `);
    columnsEnsured = true;
  } catch {
    // Non-fatal if offline
  }
}

export const tradeJournalService = {
  async getAll({ status, symbol, patternId } = {}) {
    await ensureJournalColumns();
    const conditions = [];
    if (status && status !== 'ALL') {
      conditions.push(eq(tradeJournals.status, status));
    }
    if (symbol) {
      conditions.push(eq(tradeJournals.symbol, symbol.toUpperCase()));
    }
    if (patternId && patternId !== 'ALL') {
      conditions.push(eq(tradeJournals.patternId, patternId));
    }

    let query = db.select().from(tradeJournals);
    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }
    return query.orderBy(desc(tradeJournals.updatedAt), desc(tradeJournals.createdAt));
  },

  async getById(id) {
    const rows = await db
      .select()
      .from(tradeJournals)
      .where(eq(tradeJournals.id, id))
      .limit(1);
    return rows[0] || null;
  },

  async getByOrderKey(orderKey) {
    const rows = await db
      .select()
      .from(tradeJournals)
      .where(eq(tradeJournals.orderKey, orderKey))
      .limit(1);
    return rows[0] || null;
  },

  async upsertByOrderKey(orderKey, payload = {}) {
    await ensureJournalColumns();
    const existing = await this.getByOrderKey(orderKey);
    const patch = buildJournalPatch(payload);

    if (existing) {
      const [updated] = await db
        .update(tradeJournals)
        .set(patch)
        .where(eq(tradeJournals.id, existing.id))
        .returning();
      await syncPatternToTrades(updated);
      return { record: updated, created: false };
    }

    const [created] = await db
      .insert(tradeJournals)
      .values({
        orderKey,
        symbol: payload.symbol || 'UNKNOWN',
        side: payload.side || 'LONG',
        orderType: payload.orderType || 'LIMIT',
        status: payload.status || 'PRE_TRADE',
        preImages: [],
        slImages: [],
        tpImages: [],
        ...patch,
      })
      .returning();
    await syncPatternToTrades(created);
    return { record: created, created: true };
  },

  async create(payload = {}) {
    const orderKey =
      payload.orderKey ||
      payload.bybitOrderId ||
      `MANUAL:${payload.symbol || 'TRADE'}:${Date.now()}`;
    const { record } = await this.upsertByOrderKey(orderKey, payload);
    return record;
  },

  async updateById(id, payload = {}) {
    const patch = buildJournalPatch(payload);
    const [updated] = await db
      .update(tradeJournals)
      .set(patch)
      .where(eq(tradeJournals.id, id))
      .returning();
    return updated || null;
  },

  async remove(id) {
    const [deleted] = await db
      .delete(tradeJournals)
      .where(eq(tradeJournals.id, id))
      .returning();
    return deleted || null;
  },
};
