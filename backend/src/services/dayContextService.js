import { eq, desc, gte, lte, and, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { dayNotes, dayMacros } from '../db/schema/dayContext.js';
import { sanitizeYouTubeUrl } from '../utils/youtube.js';

let videoColsEnsured = false;
async function ensureDayContextVideoCols() {
  if (videoColsEnsured) return;
  try {
    await db.execute(sql`
      ALTER TABLE "day_notes" ADD COLUMN IF NOT EXISTS "video_url" text;
      ALTER TABLE "day_macros" ADD COLUMN IF NOT EXISTS "video_url" text;
    `);
    videoColsEnsured = true;
  } catch {
    // Non-fatal if offline
  }
}

export function normalizeLabels(labels) {
  if (!Array.isArray(labels)) return [];
  const seen = new Set();
  const result = [];
  for (const raw of labels) {
    const clean = String(raw ?? '').trim().toUpperCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

export function sanitizeImages(images) {
  if (!Array.isArray(images)) return [];
  return images
    .filter((img) => img && typeof img === 'object' && img.fileId)
    .map((img) => ({
      fileId: String(img.fileId).trim(),
      fileName: img.fileName ? String(img.fileName).trim() : 'image.png',
      folderPath: img.folderPath ? String(img.folderPath).trim() : '',
    }));
}

export const dayContextService = {
  async listAll({ date } = {}) {
    await ensureDayContextVideoCols();
    const notes = date
      ? await db.select().from(dayNotes).where(eq(dayNotes.date, date)).orderBy(desc(dayNotes.date), desc(dayNotes.createdAt))
      : await db.select().from(dayNotes).orderBy(desc(dayNotes.date), desc(dayNotes.createdAt));

    const macros = date
      ? await db.select().from(dayMacros).where(eq(dayMacros.date, date)).orderBy(desc(dayMacros.date))
      : await db.select().from(dayMacros).orderBy(desc(dayMacros.date));

    const allNotes = await db.select({ labels: dayNotes.labels }).from(dayNotes);
    const allMacros = await db.select({ labels: dayMacros.labels }).from(dayMacros);

    const noteLabelSet = new Set();
    for (const row of allNotes) {
      for (const lbl of row.labels || []) noteLabelSet.add(lbl);
    }

    const macroLabelSet = new Set();
    for (const row of allMacros) {
      for (const lbl of row.labels || []) macroLabelSet.add(lbl);
    }

    return {
      notes,
      macros,
      suggestedLabels: {
        noteLabels: Array.from(noteLabelSet).sort(),
        macroLabels: Array.from(macroLabelSet).sort(),
      },
    };
  },

  async getByDate(date) {
    await ensureDayContextVideoCols();
    const [macroRow] = await db
      .select()
      .from(dayMacros)
      .where(eq(dayMacros.date, date))
      .limit(1);

    const notes = await db
      .select()
      .from(dayNotes)
      .where(eq(dayNotes.date, date))
      .orderBy(desc(dayNotes.createdAt));

    const allNotes = await db.select({ labels: dayNotes.labels }).from(dayNotes);
    const allMacros = await db.select({ labels: dayMacros.labels }).from(dayMacros);

    const noteLabelSet = new Set();
    for (const row of allNotes) {
      for (const lbl of row.labels || []) noteLabelSet.add(lbl);
    }

    const macroLabelSet = new Set();
    for (const row of allMacros) {
      for (const lbl of row.labels || []) macroLabelSet.add(lbl);
    }

    return {
      date,
      macro: macroRow || null,
      notes,
      suggestedLabels: {
        noteLabels: Array.from(noteLabelSet).sort(),
        macroLabels: Array.from(macroLabelSet).sort(),
      },
    };
  },

  async getCalendarSummary({ startDate, endDate } = {}) {
    await ensureDayContextVideoCols();
    const noteWhere =
      startDate && endDate
        ? and(gte(dayNotes.date, startDate), lte(dayNotes.date, endDate))
        : undefined;
    const macroWhere =
      startDate && endDate
        ? and(gte(dayMacros.date, startDate), lte(dayMacros.date, endDate))
        : undefined;

    const noteRows = noteWhere
      ? await db.select({ date: dayNotes.date, labels: dayNotes.labels }).from(dayNotes).where(noteWhere)
      : await db.select({ date: dayNotes.date, labels: dayNotes.labels }).from(dayNotes);

    const macroRows = macroWhere
      ? await db.select().from(dayMacros).where(macroWhere)
      : await db.select().from(dayMacros);

    const summary = {};
    const ensure = (d) => {
      if (!summary[d]) {
        summary[d] = {
          noteCount: 0,
          hasMacro: false,
          macroEvent: null,
          macroVolatility: null,
          labels: [],
        };
      }
      return summary[d];
    };

    for (const n of noteRows) {
      const entry = ensure(n.date);
      entry.noteCount += 1;
      for (const lbl of n.labels || []) {
        if (!entry.labels.includes(lbl)) entry.labels.push(lbl);
      }
    }

    for (const m of macroRows) {
      const hasContent = Boolean(
        m.event ||
          m.volatility ||
          m.session ||
          m.summary ||
          m.videoUrl ||
          (m.labels && m.labels.length > 0) ||
          (m.images && m.images.length > 0)
      );
      if (!hasContent) continue;
      const entry = ensure(m.date);
      entry.hasMacro = true;
      entry.macroEvent = m.event || null;
      entry.macroVolatility = m.volatility || null;
      for (const lbl of m.labels || []) {
        if (!entry.labels.includes(lbl)) entry.labels.push(lbl);
      }
    }

    return summary;
  },

  async upsertMacro(date, payload) {
    await ensureDayContextVideoCols();
    const values = {
      date,
      event: payload.event ? String(payload.event).trim() : null,
      volatility: payload.volatility ? String(payload.volatility).trim() : null,
      session: payload.session ? String(payload.session).trim() : null,
      summary: payload.summary ? String(payload.summary).trim() : null,
      labels: normalizeLabels(payload.labels),
      images: sanitizeImages(payload.images),
      videoUrl: payload.videoUrl !== undefined ? sanitizeYouTubeUrl(payload.videoUrl) : null,
      updatedAt: new Date(),
    };

    const [existing] = await db
      .select()
      .from(dayMacros)
      .where(eq(dayMacros.date, date))
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(dayMacros)
        .set(values)
        .where(eq(dayMacros.id, existing.id))
        .returning();
      return { record: updated, created: false };
    }

    const [created] = await db.insert(dayMacros).values(values).returning();
    return { record: created, created: true };
  },

  async createNote(payload) {
    await ensureDayContextVideoCols();
    const [created] = await db
      .insert(dayNotes)
      .values({
        date: String(payload.date).trim(),
        title: String(payload.title || '').trim(),
        content: String(payload.content || '').trim(),
        patternId: payload.patternId || null,
        labels: normalizeLabels(payload.labels),
        images: sanitizeImages(payload.images),
        videoUrl: payload.videoUrl !== undefined ? sanitizeYouTubeUrl(payload.videoUrl) : null,
      })
      .returning();
    return created;
  },

  async updateNote(id, payload) {
    await ensureDayContextVideoCols();
    const updateValues = {
      updatedAt: new Date(),
    };
    if (payload.title !== undefined) updateValues.title = String(payload.title).trim();
    if (payload.content !== undefined) updateValues.content = String(payload.content).trim();
    if (payload.patternId !== undefined) updateValues.patternId = payload.patternId || null;
    if (payload.labels !== undefined) updateValues.labels = normalizeLabels(payload.labels);
    if (payload.images !== undefined) updateValues.images = sanitizeImages(payload.images);
    if (payload.videoUrl !== undefined) updateValues.videoUrl = sanitizeYouTubeUrl(payload.videoUrl);

    const [updated] = await db
      .update(dayNotes)
      .set(updateValues)
      .where(eq(dayNotes.id, id))
      .returning();
    return updated || null;
  },

  async deleteNote(id) {
    const [deleted] = await db
      .delete(dayNotes)
      .where(eq(dayNotes.id, id))
      .returning();
    return deleted || null;
  },
};
