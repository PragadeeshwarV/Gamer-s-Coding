import type { OfflinePackItem } from './api';

export interface StoredOfflinePack {
  id: string;
  kind: 'roadmap' | 'glossary' | 'challenges';
  version: string;
  category: string;
  difficulty: string;
  language: string;
  title: string;
  description: string;
  lessonCount: number;
  itemTitles: string[];
  estimatedMinutes: number;
  sha256: string;
  sizeBytes: number;
  downloadedAt: string;
  data: unknown;
}

export interface OfflinePackProgress {
  packId: string;
  completedIds: string[];
  quizScores: Record<string, { selected: string; correct: boolean }>;
  updatedAt: string;
}

export interface QueuedSyncEvent {
  eventId: string;
  packId: string;
  action: string;
  payload: Record<string, unknown>;
  clientUpdatedAt: string;
}

const DB_NAME = 'gc_offline_vault_v1';
const DB_VERSION = 1;
const STORE_PACKS = 'packs';
const STORE_PROGRESS = 'progress';
const STORE_QUEUE = 'queue';
const FALLBACK_KEY = 'gc_offline_vault_fallback_v1';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PACKS)) {
          db.createObjectStore(STORE_PACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
          db.createObjectStore(STORE_PROGRESS, { keyPath: 'packId' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'eventId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openVaultDb();
  if (!db) {
    try {
      const raw = window.localStorage.getItem(`${FALLBACK_KEY}_${storeName}`);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPut<T>(storeName: string, keyValue: string, item: T): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    const existing = await idbGetAll<Record<string, unknown>>(storeName);
    const keyProp = storeName === STORE_PACKS ? 'id' : storeName === STORE_PROGRESS ? 'packId' : 'eventId';
    const next = existing.filter((x) => x[keyProp] !== keyValue).concat(item as unknown as Record<string, unknown>);
    window.localStorage.setItem(`${FALLBACK_KEY}_${storeName}`, JSON.stringify(next));
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
  });
}

async function idbDelete(storeName: string, keyValue: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    const existing = await idbGetAll<Record<string, unknown>>(storeName);
    const keyProp = storeName === STORE_PACKS ? 'id' : storeName === STORE_PROGRESS ? 'packId' : 'eventId';
    const next = existing.filter((x) => x[keyProp] !== keyValue);
    window.localStorage.setItem(`${FALLBACK_KEY}_${storeName}`, JSON.stringify(next));
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(keyValue);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB delete failed'));
  });
}

async function idbClear(storeName: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    window.localStorage.removeItem(`${FALLBACK_KEY}_${storeName}`);
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function listStoredPacks(): Promise<StoredOfflinePack[]> {
  return idbGetAll<StoredOfflinePack>(STORE_PACKS);
}

export async function savePackToVault(pack: OfflinePackItem): Promise<StoredOfflinePack> {
  const record: StoredOfflinePack = {
    id: pack.id,
    kind: pack.kind,
    version: pack.version || '1.0.0',
    category: pack.category || (pack.kind === 'glossary' ? 'Reference' : 'Languages'),
    difficulty: pack.difficulty || 'Beginner to Core',
    language: pack.language || 'general',
    title: pack.title,
    description: pack.description,
    lessonCount: pack.lessonCount,
    itemTitles: pack.itemTitles || [],
    estimatedMinutes: pack.estimatedMinutes || 20,
    sha256: pack.sha256 || '',
    sizeBytes: pack.sizeBytes,
    downloadedAt: new Date().toISOString(),
    data: pack.data,
  };
  await idbPut(STORE_PACKS, record.id, record);
  return record;
}

export async function removePackFromVault(packId: string): Promise<void> {
  await idbDelete(STORE_PACKS, packId);
}

export async function listAllPackProgress(): Promise<Record<string, OfflinePackProgress>> {
  const items = await idbGetAll<OfflinePackProgress>(STORE_PROGRESS);
  const out: Record<string, OfflinePackProgress> = {};
  for (const item of items) {
    out[item.packId] = item;
  }
  return out;
}

export async function savePackProgress(progress: OfflinePackProgress): Promise<void> {
  await idbPut(STORE_PROGRESS, progress.packId, progress);
}

export async function listQueuedSyncEvents(): Promise<QueuedSyncEvent[]> {
  return idbGetAll<QueuedSyncEvent>(STORE_QUEUE);
}

export async function enqueueSyncEvent(event: Omit<QueuedSyncEvent, 'eventId'>): Promise<QueuedSyncEvent> {
  const rec: QueuedSyncEvent = {
    ...event,
    eventId: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  };
  await idbPut(STORE_QUEUE, rec.eventId, rec);
  return rec;
}

export async function clearQueuedSyncEvents(): Promise<void> {
  await idbClear(STORE_QUEUE);
}

export async function getStorageUsageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  backendKind: 'IndexedDB' | 'localStorage';
}> {
  const hasIdb = typeof window !== 'undefined' && 'indexedDB' in window;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: Number(est.usage || 0),
        quotaBytes: Number(est.quota || 0),
        backendKind: hasIdb ? 'IndexedDB' : 'localStorage',
      };
    }
  } catch {
    // ignore
  }
  return { usageBytes: 0, quotaBytes: 0, backendKind: hasIdb ? 'IndexedDB' : 'localStorage' };
}
