import { api } from '../api/client.js';
import { db } from './db.js';

export const generateOfflineId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

/**
 * Caches products, active accounts, shop settings, and recent sales into IndexedDB.
 */
export const syncLocalCatalogCache = async () => {
  if (!navigator.onLine) return;
  try {
    const [prodRes, accRes, settingsRes, salesRes] = await Promise.all([
      api.get('/products'),
      api.get('/accounts'),
      api.get('/settings'),
      api.get('/sales'),
    ]);

    await db.transaction('rw', db.products, db.accounts, db.shopSettings, db.sales, async () => {
      if (Array.isArray(prodRes.data.products)) {
        await db.products.clear();
        await db.products.bulkPut(prodRes.data.products);
      }
      if (Array.isArray(accRes.data.accounts)) {
        await db.accounts.clear();
        await db.accounts.bulkPut(accRes.data.accounts);
      }
      if (settingsRes.data.settings) {
        await db.shopSettings.put({ key: 'default', ...settingsRes.data.settings });
      }
      if (Array.isArray(salesRes.data.sales)) {
        await db.sales.clear();
        await db.sales.bulkPut(salesRes.data.sales);
      }
    });
  } catch {
    // Silent fallback when offline or server unreachable
  }
};

export const getPendingSyncCount = () => db.syncQueue.count();

export const enqueueOfflineOperation = async ({ type, payload, createdAt = new Date().toISOString() }) => {
  const offlineId = generateOfflineId();
  await db.syncQueue.put({
    offlineId,
    type,
    createdAt,
    payload,
  });
  window.dispatchEvent(new CustomEvent('sync:queue-updated'));
  return offlineId;
};

let syncInProgress = false;

/**
 * Pushes queued offline operations to POST /api/sync/batch in chronological order.
 */
export const flushSyncQueue = async () => {
  if (!navigator.onLine || syncInProgress) return { syncedCount: 0, failedCount: 0 };
  const pending = await db.syncQueue.orderBy('createdAt').toArray();
  if (pending.length === 0) return { syncedCount: 0, failedCount: 0 };

  syncInProgress = true;
  try {
    const { data } = await api.post('/sync/batch', { operations: pending });
    const doneIds = (data.results || [])
      .filter((r) => r.status === 'synced' || r.status === 'duplicate')
      .map((r) => r.offlineId);

    if (doneIds.length > 0) {
      await db.syncQueue.bulkDelete(doneIds);
      await syncLocalCatalogCache();
      window.dispatchEvent(new CustomEvent('sync:queue-updated'));
    }

    return {
      syncedCount: data.syncedCount || 0,
      failedCount: data.failedCount || 0,
    };
  } catch {
    return { syncedCount: 0, failedCount: pending.length };
  } finally {
    syncInProgress = false;
  }
};
