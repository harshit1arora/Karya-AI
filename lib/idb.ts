// Minimal IndexedDB wrapper for evidence blobs and offline drafts.
// Guarded so it is a no-op during SSR.

import { workspaceKey } from "./workspace-key";
const DB_VERSION = 1;
const STORE = "blobs";

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open("kaarya-work-" + workspaceKey(), DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
  return dbPromise;
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

export async function putBlob(key: string, value: Blob | string): Promise<void> {
  try {
    await tx<IDBValidKey>(STORE, "readwrite", (s) => s.put(value, key));
  } catch {
    /* offline cache is best-effort; the in-memory copy stays authoritative */
  }
}

export async function getBlob(key: string): Promise<Blob | string | undefined> {
  try {
    return await tx<Blob | string | undefined>(STORE, "readonly", (s) => s.get(key));
  } catch {
    return undefined;
  }
}

export async function saveDraft(taskId: string, snapshot: unknown): Promise<void> {
  try {
    await tx<IDBValidKey>("drafts", "readwrite", (s) => s.put(snapshot, taskId));
  } catch {
    /* noop */
  }
}

export async function loadDraft<T>(taskId: string): Promise<T | undefined> {
  try {
    return await tx<T | undefined>("drafts", "readonly", (s) => s.get(taskId));
  } catch {
    return undefined;
  }
}

export async function clearAll(): Promise<void> {
  try {
    await tx<undefined>(STORE, "readwrite", (s) => s.clear() as unknown as IDBRequest<undefined>);
    await tx<undefined>("drafts", "readwrite", (s) => s.clear() as unknown as IDBRequest<undefined>);
  } catch {
    /* noop */
  }
}
