import { storage } from '@/utils/storage';
import { getMarketImage, saveMarketImage, deleteMarketImage } from '@/utils/imageStorage';
import { MARKET_VIEW_TIMEFRAMES } from '@/constants/timeframes';

const DAY_PAGES_KEY = 'trading_day_pages';

/**
 * Retrieves all stored daily pages across all dates.
 */
export function getAllStoredPages() {
  return storage.get(DAY_PAGES_KEY, []);
}

/**
 * Retrieves pages specifically for a given dateString (e.g. "2026-11-11").
 * Also handles backward compatibility by importing legacy notes if no structured page exists yet.
 */
export async function getPagesForDate(dateString) {
  const allPages = getAllStoredPages();
  let datePages = allPages.filter((p) => p.date === dateString);

  // If no pages exist yet in the new system, check for legacy day data to migrate seamlessly
  if (datePages.length === 0) {
    const legacyNotes = storage.get(`market_notes_${dateString}`, null);
    const legacyStrategy = storage.get(`market_strategy_${dateString}`, 'GENERAL');
    const legacyBias = storage.get(`market_bias_${dateString}`, 'BULLISH');
    const legacySubmittedAt = storage.get(`market_submitted_at_${dateString}`, null);

    // Also check if any legacy images exist in IndexedDB
    const legacyImages = {};
    for (const tf of MARKET_VIEW_TIMEFRAMES) {
      const record = await getMarketImage(dateString, tf.key);
      if (record && record.dataUrl) {
        legacyImages[tf.key] = record.dataUrl;
      }
    }

    if (legacyNotes || Object.keys(legacyImages).length > 0 || legacySubmittedAt) {
      const migratedPage = {
        id: `page_${dateString}_${Date.now()}`,
        date: dateString,
        title: 'Session-01 (Daily Review)',
        sessionName: 'Session-01',
        notes: legacyNotes || '',
        strategyId: legacyStrategy,
        bias: legacyBias,
        images: legacyImages,
        createdAt: legacySubmittedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      allPages.push(migratedPage);
      storage.set(DAY_PAGES_KEY, allPages);
      datePages = [migratedPage];
    }
  }

  return datePages;
}

/**
 * Creates and saves a new page for a date
 */
export async function createDayPage({
  dateString,
  title,
  sessionName,
  notes,
  strategyId = 'GENERAL',
  bias = 'BULLISH',
  images = {},
  driveFolder = null,
}) {
  const allPages = getAllStoredPages();
  const existingForDate = allPages.filter((p) => p.date === dateString);

  const sessionNum = existingForDate.length + 1;
  const resolvedSessionName = sessionName || `Session-${String(sessionNum).padStart(2, '0')}`;
  const resolvedTitle = title || `${resolvedSessionName} Analysis`;

  const newPage = {
    id: `page_${dateString}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    date: dateString,
    title: resolvedTitle,
    sessionName: resolvedSessionName,
    notes: notes || '',
    strategyId,
    bias,
    images: { ...images },
    driveFolder,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  allPages.push(newPage);
  storage.set(DAY_PAGES_KEY, allPages);

  // Sync primary images to IndexedDB for offline fast loading
  for (const [tfKey, dataUrl] of Object.entries(images)) {
    if (dataUrl && dataUrl.startsWith('data:image')) {
      await saveMarketImage(dateString, tfKey, dataUrl);
    }
  }

  return newPage;
}

/**
 * Updates an existing page by its ID
 */
export async function updateDayPage(pageId, updates) {
  const allPages = getAllStoredPages();
  const index = allPages.findIndex((p) => p.id === pageId);
  if (index === -1) throw new Error('Page not found');

  const updatedPage = {
    ...allPages[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  allPages[index] = updatedPage;
  storage.set(DAY_PAGES_KEY, allPages);

  // If images were updated, persist to IndexedDB
  if (updates.images) {
    for (const [tfKey, dataUrl] of Object.entries(updates.images)) {
      if (dataUrl && dataUrl.startsWith('data:image')) {
        await saveMarketImage(updatedPage.date, tfKey, dataUrl);
      }
    }
  }

  return updatedPage;
}

/**
 * Deletes a page by its ID
 */
export async function deleteDayPage(pageId) {
  const allPages = getAllStoredPages();
  const filtered = allPages.filter((p) => p.id !== pageId);
  storage.set(DAY_PAGES_KEY, filtered);
  return true;
}
