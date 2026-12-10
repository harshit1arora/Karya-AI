// Minimal IndexedDB wrapper for evidence blobs and offline drafts.
// Guarded so it is a no-op during SSR.

import { workspaceKey } from "./workspace-key";
const DB_VERSION = 2;
const STORE = "blobs";

const databases = new Map<string, Promise<IDBDatabase>>();

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  const key = workspaceKey();
  const existing = databases.get(key);
  if (existing) return existing;
  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("kaarya-work-" + key, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts");
      if (!db.objectStoreNames.contains("sync-queue")) db.createObjectStore("sync-queue");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
  databases.set(key, promise);
  return promise;
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    let result: T;
    req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? req.error ?? new Error("IndexedDB transaction failed"));
    t.onabort = () => reject(t.error ?? new Error("IndexedDB transaction aborted"));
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
    await tx<undefined>("sync-queue", "readwrite", (s) => s.clear() as unknown as IDBRequest<undefined>);
  } catch {
    /* noop */
  }
}

export interface QueuedCommand {
  id: string;
  actorId: string;
  taskId: string;
  baseVersion: number;
  path: string;
  body?: Record<string, unknown>;
  upload?: { stepId: string; type: string; label: string; file: Blob; name: string; supersedes?: string };
  voice?: { stepId: string; file: Blob; name: string; lang: string };
  createdAt: string;
}

export async function enqueueCommand(command: QueuedCommand): Promise<void> {
  await tx<IDBValidKey>("sync-queue", "readwrite", (s) => s.put(command, command.id));
}

export async function queuedCommands(): Promise<QueuedCommand[]> {
  const items = await tx<QueuedCommand[]>("sync-queue", "readonly", (s) => s.getAll());
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeQueuedCommand(id: string): Promise<void> {
  await tx<undefined>("sync-queue", "readwrite", (s) => s.delete(id) as unknown as IDBRequest<undefined>);
}

export async function replaceQueuedCommand(command: QueuedCommand): Promise<void> {
  await tx<IDBValidKey>("sync-queue", "readwrite", (s) => s.put(command, command.id));
}
