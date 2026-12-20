import { eq, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { riskGuardrails } from '../db/schema/riskGuardrails.js';

export const DEFAULT_RISK_GUARDRAILS = {
  dailyMaxLoss: 150,
  maxTradesPerDay: 5,
  maxConsecutiveLosses: 3,
  strategyDrawdownAlert: 500,
  enabled: true,
};

let tableReady = false;

async function ensureTable() {
  if (tableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "risk_guardrails" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "daily_max_loss" numeric(12, 2) DEFAULT '150.00' NOT NULL,
      "max_trades_per_day" integer DEFAULT 5 NOT NULL,
      "max_consecutive_losses" integer DEFAULT 3 NOT NULL,
      "strategy_drawdown_alert" numeric(12, 2) DEFAULT '500.00' NOT NULL,
      "enabled" boolean DEFAULT true NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
  `);
  tableReady = true;
}

function serializeRow(row) {
  if (!row) return { ...DEFAULT_RISK_GUARDRAILS };
  return {
    id: row.id,
    dailyMaxLoss: Number(row.dailyMaxLoss ?? DEFAULT_RISK_GUARDRAILS.dailyMaxLoss),
    maxTradesPerDay: Number(row.maxTradesPerDay ?? DEFAULT_RISK_GUARDRAILS.maxTradesPerDay),
    maxConsecutiveLosses: Number(row.maxConsecutiveLosses ?? DEFAULT_RISK_GUARDRAILS.maxConsecutiveLosses),
    strategyDrawdownAlert: Number(row.strategyDrawdownAlert ?? DEFAULT_RISK_GUARDRAILS.strategyDrawdownAlert),
    enabled: Boolean(row.enabled),
    updatedAt: row.updatedAt,
  };
}

export const riskGuardrailsService = {
  async get() {
    try {
      await ensureTable();
      const rows = await db.select().from(riskGuardrails).limit(1);
      if (rows.length > 0) return serializeRow(rows[0]);

      const [created] = await db
        .insert(riskGuardrails)
        .values({
          dailyMaxLoss: DEFAULT_RISK_GUARDRAILS.dailyMaxLoss.toFixed(2),
          maxTradesPerDay: DEFAULT_RISK_GUARDRAILS.maxTradesPerDay,
          maxConsecutiveLosses: DEFAULT_RISK_GUARDRAILS.maxConsecutiveLosses,
          strategyDrawdownAlert: DEFAULT_RISK_GUARDRAILS.strategyDrawdownAlert.toFixed(2),
          enabled: DEFAULT_RISK_GUARDRAILS.enabled,
        })
        .returning();
      return serializeRow(created);
    } catch (err) {
      console.warn('[RiskGuardrailsService] Falling back to defaults:', err.message);
      return { ...DEFAULT_RISK_GUARDRAILS };
    }
  },

  async update(payload = {}) {
    await ensureTable();
    const current = await this.get();

    const dailyMaxLoss = Math.max(0, Number(payload.dailyMaxLoss ?? current.dailyMaxLoss) || 0);
    const maxTradesPerDay = Math.max(1, Math.round(Number(payload.maxTradesPerDay ?? current.maxTradesPerDay) || 1));
    const maxConsecutiveLosses = Math.max(1, Math.round(Number(payload.maxConsecutiveLosses ?? current.maxConsecutiveLosses) || 1));
    const strategyDrawdownAlert = Math.max(0, Number(payload.strategyDrawdownAlert ?? current.strategyDrawdownAlert) || 0);
    const enabled = payload.enabled !== undefined ? Boolean(payload.enabled) : current.enabled;

    const patch = {
      dailyMaxLoss: dailyMaxLoss.toFixed(2),
      maxTradesPerDay,
      maxConsecutiveLosses,
      strategyDrawdownAlert: strategyDrawdownAlert.toFixed(2),
      enabled,
      updatedAt: new Date(),
    };

    if (current.id) {
      const [updated] = await db
        .update(riskGuardrails)
        .set(patch)
        .where(eq(riskGuardrails.id, current.id))
        .returning();
      return serializeRow(updated);
    }

    const [created] = await db.insert(riskGuardrails).values(patch).returning();
    return serializeRow(created);
  },
};
