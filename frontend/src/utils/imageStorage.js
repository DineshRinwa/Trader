/**
 * Free client-side image storage using browser IndexedDB.
 * Completely free ($0 cost, no paid APIs) and supports storing full-resolution
 * chart screenshots following Option A naming: "{date}_{timeframe}.png".
 */

const DB_NAME = 'TradingTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'market_images';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'fileName' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Returns Option A standard file name: "{date}_{timeframe}.png"
 * e.g., "2026-10-30_1h.png", "2026-10-30_4h.png"
 */
export function getStandardFileName(dateString, timeframe) {
  const sanitizedTf = timeframe.toLowerCase().replace(/\s+/g, '');
  return `${dateString}_${sanitizedTf}.png`;
}

/**
 * Saves image data URL with standard Option A naming
 */
export async function saveMarketImage(dateString, timeframe, dataUrl) {
  const fileName = getStandardFileName(dateString, timeframe);
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    const record = {
      fileName,
      date: dateString,
      timeframe,
      dataUrl,
      updatedAt: new Date().toISOString(),
    };

    const request = store.put(record);
    request.onsuccess = () => resolve(record);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Retrieves market image for a specific date and timeframe
 */
export async function getMarketImage(dateString, timeframe) {
  const fileName = getStandardFileName(dateString, timeframe);
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(fileName);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Retrieves all timeframe images for a given date
 */
export async function getAllImagesForDate(dateString) {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const all = request.result || [];
      const forDate = all.filter((item) => item.date === dateString);
      resolve(forDate);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Deletes an image for a specific date and timeframe
 */
export async function deleteMarketImage(dateString, timeframe) {
  const fileName = getStandardFileName(dateString, timeframe);
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(fileName);

    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error);
  });
}

