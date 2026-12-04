const DB_NAME = 'leave-vault-db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_attendance';

function openDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'date' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = (err) => {
      console.warn('[PendingAttendance] IndexedDB open error:', err);
      resolve(null);
    };
  });
}

/**
 * Retrieves all pending attendance check-ins saved from background notification clicks.
 */
export async function getPendingAttendance() {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      if (!db.objectStoreNames.contains(STORE_NAME)) return resolve([]);
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch (err) {
      console.warn('[PendingAttendance] getAll error:', err);
      resolve([]);
    }
  });
}

/**
 * Saves a pending attendance check-in to IndexedDB.
 */
export async function savePendingAttendance(record) {
  const db = await openDb();
  if (!db || !record?.date) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (err) {
      console.warn('[PendingAttendance] save error:', err);
      resolve(false);
    }
  });
}

/**
 * Clears a specific date or all records from the pending attendance store.
 */
export async function clearPendingAttendance(date = null) {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      if (!db.objectStoreNames.contains(STORE_NAME)) return resolve();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (date) {
        store.delete(date);
      } else {
        store.clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (err) {
      console.warn('[PendingAttendance] clear error:', err);
      resolve();
    }
  });
}
